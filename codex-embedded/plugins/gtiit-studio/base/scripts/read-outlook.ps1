param(
    [ValidateRange(1, 200)]
    [int]$MaxMessages = 30,

    [ValidateRange(1, 720)]
    [int]$WindowHours = 24,

    # Optional explicit UTC epoch-millisecond range. Both values must be
    # supplied together; when present they replace WindowHours.
    [ValidateRange(0, 9999999999999)]
    [long]$RangeStartMs = 0,

    [ValidateRange(0, 9999999999999)]
    [long]$RangeEndMs = 0
)

# Read-only Outlook digest reader for the new Outlook for Windows (olk).
# It reads list metadata and, for the short list being summarised, selects each
# row through UI Automation so the reading pane exposes the message body. It
# never invokes ribbon buttons, sends, deletes, moves, marks read/unread,
# exports mail, or opens a network connection. Selecting a row changes only the
# visible Outlook selection. Output is one UTF-8 JSON object on stdout;
# failures are also JSON with exit 0.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$WarningPreference = 'SilentlyContinue'
$VerbosePreference = 'SilentlyContinue'
$DebugPreference = 'SilentlyContinue'
$InformationPreference = 'SilentlyContinue'

$script:Invariant = [System.Globalization.CultureInfo]::InvariantCulture

function Write-OutlookJson {
    param([Parameter(Mandatory = $true)]$Payload)
    $json = $Payload | ConvertTo-Json -Depth 6 -Compress
    [Console]::Out.WriteLine($json)
    [Console]::Out.Flush()
}

function Get-SanitizedText {
    param(
        [AllowNull()][AllowEmptyString()][string]$Text,
        [int]$MaxLength = 400
    )
    if ($null -eq $Text) { return '' }
    $value = [string]$Text
    $value = $value -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B-\u200D\uFEFF\uFFFC]', ' '
    $value = $value -replace '\s+', ' '
    $value = $value.Trim()
    if ($MaxLength -gt 0 -and $value.Length -gt $MaxLength) {
        $value = $value.Substring(0, $MaxLength)
    }
    return $value
}

function Get-SanitizedBodyText {
    param(
        [AllowNull()][AllowEmptyString()][string]$Text,
        [int]$MaxLength = 12000
    )
    if ($null -eq $Text) { return '' }
    $value = [string]$Text
    $value = $value -replace "`r`n", "`n" -replace "`r", "`n"
    $value = $value -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B-\u200D\uFEFF\uFFFC]', ' '
    $value = $value -replace "[`t ]+", ' '
    $value = $value -replace "`n{3,}", "`n`n"
    $value = $value.Trim()
    if ($MaxLength -gt 0 -and $value.Length -gt $MaxLength) {
        $value = $value.Substring(0, $MaxLength)
    }
    return $value
}

# ---------------------------------------------------------------------------
# Localized timestamp parsing
# ---------------------------------------------------------------------------

function Get-TimePartsOfDay {
    param([AllowNull()][AllowEmptyString()][string]$Text)
    if ($null -eq $Text) { return $null }
    $t = $Text.Trim()
    if ($t -eq '') { return $null }
    $t = $t -replace '\s+', ' '

    # Chinese period + colon/点, e.g. 下午4:44, 上午 09:05, 下午4点44分.
    $m = [regex]::Match($t, '^(上午|早上|凌晨|中午|下午|傍晚|晚上)\s*(\d{1,2})\s*[:：]\s*(\d{2})(?:\s*[:：]\s*\d{2})?$')
    if ($m.Success) {
        $period = $m.Groups[1].Value
        $hour = [int]$m.Groups[2].Value
        $minute = [int]$m.Groups[3].Value
        if ($hour -lt 0 -or $hour -gt 23 -or $minute -lt 0 -or $minute -gt 59) { return $null }
        if ($period -eq '下午' -or $period -eq '傍晚' -or $period -eq '晚上') {
            if ($hour -lt 12) { $hour += 12 }
        } elseif ($period -eq '中午') {
            if ($hour -ge 1 -and $hour -lt 11) { $hour += 12 }
        } else {
            if ($hour -eq 12) { $hour = 0 }
        }
        return [pscustomobject]@{ Hour = $hour; Minute = $minute; Second = 0 }
    }

    $m = [regex]::Match($t, '^(上午|早上|凌晨|中午|下午|傍晚|晚上)\s*(\d{1,2})\s*[点點时時](?:\s*(\d{1,2})\s*分?)?$')
    if ($m.Success) {
        $period = $m.Groups[1].Value
        $hour = [int]$m.Groups[2].Value
        $minute = 0
        if ($m.Groups[3].Success -and $m.Groups[3].Value -ne '') { $minute = [int]$m.Groups[3].Value }
        if ($hour -lt 0 -or $hour -gt 23 -or $minute -lt 0 -or $minute -gt 59) { return $null }
        if ($period -eq '下午' -or $period -eq '傍晚' -or $period -eq '晚上') {
            if ($hour -lt 12) { $hour += 12 }
        } elseif ($period -eq '中午') {
            if ($hour -ge 1 -and $hour -lt 11) { $hour += 12 }
        } else {
            if ($hour -eq 12) { $hour = 0 }
        }
        return [pscustomobject]@{ Hour = $hour; Minute = $minute; Second = 0 }
    }

    # English 12-hour clock, e.g. 4:44 PM or 4:44 p.m.
    $m = [regex]::Match($t, '^(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*\d{2})?\s*([AaPp])\.?\s*[Mm]\.?$')
    if ($m.Success) {
        $hour = [int]$m.Groups[1].Value
        $minute = [int]$m.Groups[2].Value
        if ($hour -lt 1 -or $hour -gt 12 -or $minute -lt 0 -or $minute -gt 59) { return $null }
        $isPm = $m.Groups[3].Value -eq 'p' -or $m.Groups[3].Value -eq 'P'
        $hour = $hour % 12
        if ($isPm) { $hour += 12 }
        return [pscustomobject]@{ Hour = $hour; Minute = $minute; Second = 0 }
    }

    # 24-hour clock, e.g. 16:44 or 09:05:12.
    $m = [regex]::Match($t, '^([01]?\d|2[0-3])\s*[:：]\s*([0-5]\d)(?:\s*[:：]\s*[0-5]\d)?$')
    if ($m.Success) {
        return [pscustomobject]@{
            Hour = [int]$m.Groups[1].Value
            Minute = [int]$m.Groups[2].Value
            Second = 0
        }
    }
    return $null
}

function Join-OutlookLocalDate {
    param(
        [int]$Year,
        [int]$Month,
        [int]$Day,
        [AllowNull()][AllowEmptyString()][string]$TimeText,
        [datetime]$Now
    )
    $hour = 0
    $minute = 0
    $second = 0
    $time = ''
    if ($null -ne $TimeText) { $time = $TimeText.Trim() }
    $time = $time -replace '^at\s+', ''
    $time = $time.Trim([char[]]@(' ', ',', '，'))
    if ($time -ne '') {
        $parts = Get-TimePartsOfDay -Text $time
        if ($null -eq $parts) { return $null }
        $hour = [int]$parts.Hour
        $minute = [int]$parts.Minute
        $second = [int]$parts.Second
    }
    try {
        $date = New-Object -TypeName 'System.DateTime' -ArgumentList @($Year, $Month, $Day, $hour, $minute, $second)
        return [datetime]::SpecifyKind($date, [System.DateTimeKind]::Local)
    } catch {
        return $null
    }
}

function Get-InferredLocalDate {
    param(
        [int]$Month,
        [int]$Day,
        [AllowNull()][AllowEmptyString()][string]$TimeText,
        [datetime]$Now
    )
    $year = $Now.Year
    $candidate = Join-OutlookLocalDate -Year $year -Month $Month -Day $Day -TimeText $TimeText -Now $Now
    if ($null -eq $candidate -or $candidate -gt $Now.AddMinutes(2)) {
        $candidate = Join-OutlookLocalDate -Year ($year - 1) -Month $Month -Day $Day -TimeText $TimeText -Now $Now
    }
    return $candidate
}

function ConvertFrom-OutlookTimeText {
    param(
        [AllowNull()][AllowEmptyString()][string]$Text,
        [datetime]$Now
    )
    if ($null -eq $Text) { return $null }
    $t = [string]$Text
    $t = $t -replace '[\u00A0\u200B-\u200D\uFEFF]', ' '
    $t = $t -replace '\s+', ' '
    $t = $t.Trim([char[]]@(' ', ',', '，', ';', '；', '•', '·', '|', '-', '–', '—'))
    if ($t -eq '') { return $null }

    # Relative minute/hour/day expressions.
    if ($t -match '^(刚刚|刚才|just now)$') { return $Now }

    $m = [regex]::Match($t, '^(\d{1,3})\s*(分钟|分鐘|minutes?|mins?|min)\s*(?:前|ago)$')
    if ($m.Success) {
        $n = [int]$m.Groups[1].Value
        if ($n -gt 100000) { return $null }
        return $Now.AddMinutes(-$n)
    }
    $m = [regex]::Match($t, '^(\d{1,3})\s*(小时|小時|hours?|hrs?|hr|h)\s*(?:前|ago)$')
    if ($m.Success) {
        $n = [int]$m.Groups[1].Value
        if ($n -gt 100000) { return $null }
        return $Now.AddHours(-$n)
    }
    $m = [regex]::Match($t, '^(\d{1,3})\s*(天|days?)\s*(?:前|ago)$')
    if ($m.Success) {
        $n = [int]$m.Groups[1].Value
        if ($n -gt 100000) { return $null }
        return $Now.AddDays(-$n)
    }

    # Chinese relative day words.
    $m = [regex]::Match($t, '^(今天|今日|昨天|昨日|前天)\s*(.*)$')
    if ($m.Success) {
        $dayOffset = 0
        $word = $m.Groups[1].Value
        if ($word -eq '昨天' -or $word -eq '昨日') { $dayOffset = -1 }
        elseif ($word -eq '前天') { $dayOffset = -2 }
        $base = $Now.Date.AddDays($dayOffset)
        $rest = $m.Groups[2].Value.Trim()
        if ($rest -eq '') { return $base }
        $parts = Get-TimePartsOfDay -Text $rest
        if ($null -eq $parts) { return $null }
        return $base.AddHours([int]$parts.Hour).AddMinutes([int]$parts.Minute).AddSeconds([int]$parts.Second)
    }

    # English relative day words.
    $m = [regex]::Match($t, '^(today|yesterday)(?:\s*,?\s*(.*))?$', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($m.Success) {
        $base = $Now.Date
        if ($m.Groups[1].Value.ToLowerInvariant() -eq 'yesterday') { $base = $base.AddDays(-1) }
        $rest = ''
        if ($m.Groups[2].Success) { $rest = $m.Groups[2].Value.Trim() }
        $rest = $rest -replace '^at\s+', ''
        if ($rest -eq '') { return $base }
        $parts = Get-TimePartsOfDay -Text $rest
        if ($null -eq $parts) { return $null }
        return $base.AddHours([int]$parts.Hour).AddMinutes([int]$parts.Minute).AddSeconds([int]$parts.Second)
    }

    # Chinese weekday, e.g. 周五 16:44, 星期五, 周日 09:00.
    $m = [regex]::Match($t, '^(?:星期|周|週)\s*([一二三四五六日天])\s*(.*)$')
    if ($m.Success) {
        $weekdayMap = @{ '日' = 0; '天' = 0; '一' = 1; '二' = 2; '三' = 3; '四' = 4; '五' = 5; '六' = 6 }
        $target = [int]$weekdayMap[$m.Groups[1].Value]
        $delta = (([int]$Now.DayOfWeek - $target + 7) % 7)
        $candidate = $Now.Date.AddDays(-$delta)
        $rest = $m.Groups[2].Value.Trim()
        if ($rest -ne '') {
            $parts = Get-TimePartsOfDay -Text $rest
            if ($null -eq $parts) { return $null }
            $candidate = $candidate.AddHours([int]$parts.Hour).AddMinutes([int]$parts.Minute).AddSeconds([int]$parts.Second)
        }
        if ($candidate -gt $Now.AddMinutes(2)) { $candidate = $candidate.AddDays(-7) }
        return $candidate
    }

    # English weekday, e.g. Fri 4:44 PM, Friday, Mon.
    $m = [regex]::Match($t, '^(mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\.?(?:\s*,?\s*(.*))?$', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($m.Success) {
        $prefix = $m.Groups[1].Value.Substring(0, 3).ToLowerInvariant()
        switch ($prefix) {
            'mon' { $target = 1 }
            'tue' { $target = 2 }
            'wed' { $target = 3 }
            'thu' { $target = 4 }
            'fri' { $target = 5 }
            'sat' { $target = 6 }
            default { $target = 0 }
        }
        $delta = (([int]$Now.DayOfWeek - $target + 7) % 7)
        $candidate = $Now.Date.AddDays(-$delta)
        $rest = ''
        if ($m.Groups[2].Success) { $rest = $m.Groups[2].Value.Trim() }
        $rest = $rest -replace '^at\s+', ''
        if ($rest -ne '') {
            $parts = Get-TimePartsOfDay -Text $rest
            if ($null -eq $parts) { return $null }
            $candidate = $candidate.AddHours([int]$parts.Hour).AddMinutes([int]$parts.Minute).AddSeconds([int]$parts.Second)
        }
        if ($candidate -gt $Now.AddMinutes(2)) { $candidate = $candidate.AddDays(-7) }
        return $candidate
    }

    # Year-month-day, numeric or Chinese units.
    $m = [regex]::Match($t, '^(\d{4})\s*[年\/\-\.]\s*(\d{1,2})\s*[月\/\-\.]\s*(\d{1,2})\s*日?(?:\s+(.*))?$')
    if ($m.Success) {
        $rest = ''
        if ($m.Groups[4].Success) { $rest = $m.Groups[4].Value }
        return Join-OutlookLocalDate -Year ([int]$m.Groups[1].Value) -Month ([int]$m.Groups[2].Value) -Day ([int]$m.Groups[3].Value) -TimeText $rest -Now $Now
    }

    # Month-day-year (or unambiguous day-month-year).
    $m = [regex]::Match($t, '^(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{2,4})(?:\s+(.*))?$')
    if ($m.Success) {
        $a = [int]$m.Groups[1].Value
        $b = [int]$m.Groups[2].Value
        $year = [int]$m.Groups[3].Value
        $month = $a
        $day = $b
        if ($a -gt 12 -and $b -le 12) {
            $day = $a
            $month = $b
        }
        if ($year -lt 100) { $year += 2000 }
        $rest = ''
        if ($m.Groups[4].Success) { $rest = $m.Groups[4].Value }
        return Join-OutlookLocalDate -Year $year -Month $month -Day $day -TimeText $rest -Now $Now
    }

    # Month-day without year. Slash/dot dates are month-first (US style used in
    # Outlook), while an unmistakable first value > 12 is accepted day-first.
    $m = [regex]::Match($t, '^(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})(?:\s+(.*))?$')
    if ($m.Success) {
        $a = [int]$m.Groups[1].Value
        $b = [int]$m.Groups[2].Value
        $month = $a
        $day = $b
        if ($a -gt 12 -and $b -le 12) {
            $day = $a
            $month = $b
        }
        $rest = ''
        if ($m.Groups[3].Success) { $rest = $m.Groups[3].Value }
        return Get-InferredLocalDate -Month $month -Day $day -TimeText $rest -Now $Now
    }

    # Chinese month/day without year, e.g. 12月18日 16:44.
    $m = [regex]::Match($t, '^(\d{1,2})\s*月\s*(\d{1,2})\s*日?(?:\s+(.*))?$')
    if ($m.Success) {
        $rest = ''
        if ($m.Groups[3].Success) { $rest = $m.Groups[3].Value }
        return Get-InferredLocalDate -Month ([int]$m.Groups[1].Value) -Day ([int]$m.Groups[2].Value) -TimeText $rest -Now $Now
    }

    # English month names in either order, with optional year/time.
    $monthsPattern = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
    $monthMap = @{
        'jan' = 1; 'feb' = 2; 'mar' = 3; 'apr' = 4; 'may' = 5; 'jun' = 6
        'jul' = 7; 'aug' = 8; 'sep' = 9; 'oct' = 10; 'nov' = 11; 'dec' = 12
    }
    $m = [regex]::Match($t, '^(' + $monthsPattern + ')\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?:\s+(.*))?$', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($m.Success) {
        $month = [int]$monthMap[$m.Groups[1].Value.Substring(0, 3).ToLowerInvariant()]
        $day = [int]$m.Groups[2].Value
        $rest = ''
        if ($m.Groups[4].Success) { $rest = $m.Groups[4].Value }
        if ($m.Groups[3].Success -and $m.Groups[3].Value -ne '') {
            return Join-OutlookLocalDate -Year ([int]$m.Groups[3].Value) -Month $month -Day $day -TimeText $rest -Now $Now
        }
        return Get-InferredLocalDate -Month $month -Day $day -TimeText $rest -Now $Now
    }
    $m = [regex]::Match($t, '^(\d{1,2})(?:st|nd|rd|th)?\s+(' + $monthsPattern + ')\.?(?:,?\s+(\d{4}))?(?:\s+(.*))?$', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($m.Success) {
        $day = [int]$m.Groups[1].Value
        $month = [int]$monthMap[$m.Groups[2].Value.Substring(0, 3).ToLowerInvariant()]
        $rest = ''
        if ($m.Groups[4].Success) { $rest = $m.Groups[4].Value }
        if ($m.Groups[3].Success -and $m.Groups[3].Value -ne '') {
            return Join-OutlookLocalDate -Year ([int]$m.Groups[3].Value) -Month $month -Day $day -TimeText $rest -Now $Now
        }
        return Get-InferredLocalDate -Month $month -Day $day -TimeText $rest -Now $Now
    }

    # Time alone means today's date. A future-looking clock time is treated as
    # yesterday so a just-after-midnight clock skew or list edge does not point
    # into the future.
    $parts = Get-TimePartsOfDay -Text $t
    if ($null -ne $parts) {
        $candidate = $Now.Date.AddHours([int]$parts.Hour).AddMinutes([int]$parts.Minute).AddSeconds([int]$parts.Second)
        if ($candidate -gt $Now.AddMinutes(2)) { $candidate = $candidate.AddDays(-1) }
        return $candidate
    }
    return $null
}

function Test-LooksLikeTimestamp {
    param([AllowNull()][AllowEmptyString()][string]$Text)
    if ([string]::IsNullOrWhiteSpace($Text)) { return $false }
    $t = [string]$Text
    if ($t -match '\d{1,2}\s*:\s*\d{2}') { return $true }
    if ($t -match '\d{1,2}\s*[\/\-\.]\s*\d{1,2}') { return $true }
    if ($t -match '\d{1,2}\s*月\s*\d{1,2}') { return $true }
    if ($t -match '今天|今日|昨天|昨日|前天|星期[一二三四五六日天]|周[一二三四五六日天]|刚刚|刚才|分钟前|小时前|天前|today|yesterday|just now|minutes? ago|hours? ago|days? ago') { return $true }
    if ($t -match '^(mon|tue|wed|thu|fri|sat|sun)(day)?\b') { return $true }
    if ($t -match '^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}') { return $true }
    return $false
}

# ---------------------------------------------------------------------------
# Safe UI Automation property helpers and list row extraction
# ---------------------------------------------------------------------------

function Get-SafeCurrentString {
    param($Element, [string]$PropertyName)
    if ($null -eq $Element) { return '' }
    try {
        $property = $Element.Current.$PropertyName
        if ($null -eq $property) { return '' }
        return [string]$property
    } catch {
        return ''
    }
}

function Test-UnreadLabel {
    param([AllowNull()][AllowEmptyString()][string]$Text)
    if ($null -eq $Text) { return $false }
    $s = ([string]$Text).Trim()
    if ($s -eq '') { return $false }
    if ($s -match '^(unread|未读|未讀|unread message|unread mail|未读邮件|未读郵件|新邮件|新郵件)$') { return $true }
    if ($s -match '^(unread|未读|未讀)\s*[,:：\-]\s*') { return $true }
    if ($s -match '^[●•]$') { return $true }
    return $false
}

function Test-AttachmentLabel {
    param([AllowNull()][AllowEmptyString()][string]$Text)
    if ($null -eq $Text) { return $false }
    $s = ([string]$Text).Trim()
    if ($s -eq '') { return $false }
    return ($s -match '^(has attachments?|with attachments?|contains attachments?|attachments?|1 attachment|附件|有附件|包含附件|带附件)$')
}

# Current Outlook builds expose a message row as one accessible Name with no
# reliable separators between sender, subject, timestamp and preview. The
# window's RootWebArea document, however, exposes those fields as separate
# lines. Prefer that layout and retain the per-item parser below as a fallback
# for earlier Outlook builds whose list rows expose newline-delimited fields.
function Get-OutlookDocumentText {
    param($Root)
    if ($null -eq $Root) { return '' }
    $documentCondition = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
        [System.Windows.Automation.ControlType]::Document
    )
    $documents = $null
    try {
        $documents = $Root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $documentCondition)
    } catch {
        return ''
    }
    if ($null -eq $documents) { return '' }
    $longest = ''
    foreach ($document in $documents) {
        try {
            $textPattern = $document.GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern)
            if ($null -eq $textPattern) { continue }
            $value = [string]$textPattern.DocumentRange.GetText(-1)
            if ($value.Length -gt $longest.Length) { $longest = $value }
        } catch {
            continue
        }
    }
    return $longest
}

function Test-OutlookListControlText {
    param([AllowNull()][AllowEmptyString()][string]$Text)
    if ([string]::IsNullOrWhiteSpace($Text)) { return $true }
    $s = Get-SanitizedText -Text $Text -MaxLength 600
    if ($s -eq '') { return $true }
    return [bool]($s -match '^(选择对话|选择会话|展开对话|收起对话|标记为未读|标记为已读|标记此邮件.*|让此邮件.*|取消标记.*|静音|忽略|删除|存档|回复|全部答复|转发|select conversation|expand conversation|collapse conversation|mark as unread|mark as read|pin this message.*|keep this message.*|mute|ignore|delete|archive|reply|reply all|forward)$')
}

function Remove-OutlookTruncatedDuplicate {
    param(
        [AllowNull()][AllowEmptyString()][string]$Text,
        [int]$MaxLength = 500
    )
    $value = Get-SanitizedText -Text $Text -MaxLength 8000
    if ($value -eq '') { return '' }
    $core = ($value -replace '\s*(?:…|\.\.\.)\s*$', '').Trim()
    $result = $core
    # A row's subject contains the visible text followed by a second, shorter
    # copy clipped with an ellipsis. Keep the first complete copy.
    for ($i = $core.Length - 1; $i -ge [int][Math]::Ceiling($core.Length / 2.0); $i -= 1) {
        $suffix = $core.Substring($i)
        if ($suffix.Length -le $i -and $core.Substring(0, $suffix.Length).TrimEnd() -ceq $suffix.TrimEnd()) {
            $result = $core.Substring(0, $i).Trim()
            break
        }
    }
    if ($result.Length -gt $MaxLength) { $result = $result.Substring(0, $MaxLength) }
    return $result
}

function Get-OutlookDocumentRows {
    param($Root, $Items, [datetime]$Now)
    $rawText = Get-OutlookDocumentText -Root $Root
    if ($rawText -eq '' -or $null -eq $Items -or $Items.Count -eq 0) { return @() }
    $lines = New-Object System.Collections.Generic.List[string]
    foreach ($line in ($rawText -split '\r?\n')) {
        $null = $lines.Add((Get-SanitizedText -Text $line -MaxLength 8000))
    }
    $anchors = New-Object System.Collections.Generic.List[int]
    for ($i = 0; $i -lt $lines.Count; $i += 1) {
        $line = $lines[$i]
        if ($line -eq '' -or $line -notmatch '\d{1,2}\s*[:：]\s*\d{2}') { continue }
        $parsedAnchor = ConvertFrom-OutlookTimeText -Text $line -Now $Now
        if ($null -eq $parsedAnchor) { continue }
        $null = $anchors.Add($i)
        if ($anchors.Count -ge $Items.Count) { break }
    }
    $records = New-Object System.Collections.Generic.List[object]
    if ($anchors.Count -eq 0) { return @() }
    for ($row = 0; $row -lt $anchors.Count; $row += 1) {
        $anchor = $anchors[$row]
        $previousAnchor = -1
        if ($row -gt 0) { $previousAnchor = $anchors[$row - 1] }
        $subjectIndex = -1
        for ($j = $anchor - 1; $j -gt $previousAnchor; $j -= 1) {
            if ($lines[$j] -ne '' -and -not (Test-OutlookListControlText $lines[$j])) {
                $subjectIndex = $j
                break
            }
        }
        $senderIndex = -1
        if ($subjectIndex -ge 0) {
            for ($j = $subjectIndex - 1; $j -gt $previousAnchor; $j -= 1) {
                if ($lines[$j] -ne '' -and -not (Test-OutlookListControlText $lines[$j])) {
                    $senderIndex = $j
                    break
                }
            }
        }
        if ($senderIndex -lt 0 -or $subjectIndex -lt 0) { continue }
        $sender = Get-SanitizedText -Text $lines[$senderIndex] -MaxLength 300
        $subject = Remove-OutlookTruncatedDuplicate -Text $lines[$subjectIndex] -MaxLength 500
        $preview = ''
        for ($j = $anchor + 1; $j -lt $lines.Count; $j += 1) {
            if ($row + 1 -lt $anchors.Count -and $j -ge $anchors[$row + 1]) { break }
            if ($lines[$j] -eq '' -or (Test-OutlookListControlText $lines[$j])) { continue }
            $preview = Get-SanitizedText -Text $lines[$j] -MaxLength 1000
            break
        }
        $item = $Items[$row]
        $itemName = Get-SanitizedText -Text (Get-SafeCurrentString -Element $item -PropertyName 'Name') -MaxLength 2000
        $unread = [bool]($itemName -match '(^|\s)(unread|未读|未讀)(\s|$)')
        $hasAttachment = [bool]($itemName -match '(^|\s)(带附件|有附件|包含附件|附件|has attachments?|with attachments?)(\s|$)')
        foreach ($propertyName in @('ItemStatus', 'HelpText')) {
            $meta = Get-SafeCurrentString -Element $item -PropertyName $propertyName
            if ($meta -eq '') { continue }
            if (Test-UnreadLabel $meta) { $unread = $true }
            if (Test-AttachmentLabel $meta) { $hasAttachment = $true }
        }
        $recordDate = ConvertFrom-OutlookTimeText -Text $lines[$anchor] -Now $Now
        if ($null -eq $recordDate) { continue }
        $receivedAt = $recordDate.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", $script:Invariant)
        $null = $records.Add([pscustomobject]@{
            Sender = $sender
            Subject = $subject
            Preview = $preview
            ReceivedAt = $receivedAt
            ReceivedText = $lines[$anchor]
            Date = $recordDate
            Unread = $unread
            HasAttachment = $hasAttachment
            SourceElement = $item
        })
    }
    return @($records.ToArray())
}

function Get-ItemFields {
    param($Item)
    $nameLines = New-Object System.Collections.Generic.List[string]
    $childFields = New-Object System.Collections.Generic.List[string]
    $name = Get-SafeCurrentString -Element $Item -PropertyName 'Name'
    if ($name -ne '') {
        foreach ($line in ($name -split '\r?\n')) {
            $clean = Get-SanitizedText -Text $line -MaxLength 600
            if ($clean -ne '' -and -not $nameLines.Contains($clean)) {
                $null = $nameLines.Add($clean)
            }
        }
    }

    # Only Text descendants of this single list row are read. No sibling detail
    # pane, document, or edit control is inspected.
    $nodes = $null
    try {
        $nodes = $Item.FindAll([System.Windows.Automation.TreeScope]::Descendants, $script:TextControlCondition)
    } catch {
        $nodes = $null
    }
    if ($null -ne $nodes) {
        $seenNodes = 0
        foreach ($node in $nodes) {
            if ($seenNodes -ge 40) { break }
            $seenNodes += 1
            $nodeName = Get-SafeCurrentString -Element $node -PropertyName 'Name'
            if ($nodeName -eq '') { continue }
            foreach ($line in ($nodeName -split '\r?\n')) {
                $clean = Get-SanitizedText -Text $line -MaxLength 600
                if ($clean -ne '' -and -not $childFields.Contains($clean)) {
                    $null = $childFields.Add($clean)
                }
            }
        }
    }

    $fields = New-Object System.Collections.Generic.List[string]
    if ($nameLines.Count -ge 2) {
        foreach ($line in $nameLines) {
            if (-not $fields.Contains($line)) { $null = $fields.Add($line) }
        }
        # Keep unread/attachment indicators exposed as child Text, but do not
        # otherwise mix fragmented child labels into a complete Name.
        foreach ($line in $childFields) {
            if ((Test-UnreadLabel $line) -or (Test-AttachmentLabel $line)) {
                if (-not $fields.Contains($line)) { $null = $fields.Add($line) }
            }
        }
    } elseif ($nameLines.Count -eq 1) {
        if ($childFields.Count -ge 2) {
            foreach ($line in $childFields) {
                if (-not $fields.Contains($line)) { $null = $fields.Add($line) }
            }
        } elseif ($childFields.Count -eq 1) {
            foreach ($line in @($nameLines[0], $childFields[0])) {
                if (-not $fields.Contains($line)) { $null = $fields.Add($line) }
            }
        } else {
            $null = $fields.Add($nameLines[0])
        }
    } else {
        foreach ($line in $childFields) {
            if (-not $fields.Contains($line)) { $null = $fields.Add($line) }
        }
    }
    return $fields.ToArray()
}

function Get-ReadingPaneBodyText {
    param($Root)
    if ($null -eq $Root) { return '' }
    $documentCondition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document)
    $documents = $null
    try { $documents = $Root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $documentCondition) } catch { return '' }
    $preferred = New-Object System.Collections.Generic.List[string]
    $fallback = New-Object System.Collections.Generic.List[string]
    if ($null -eq $documents) { return '' }
    foreach ($document in $documents) {
        $automationId = ''
        $name = ''
        try { $automationId = [string]$document.Current.AutomationId } catch { }
        try { $name = [string]$document.Current.Name } catch { }
        # The body contains inline hyperlinks as well as plain Text controls.
        # Read both in document order so linked words are not dropped from the
        # middle of sentences.
        $texts = $null
        try { $texts = $document.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition) } catch { $texts = $null }
        $parts = New-Object System.Collections.Generic.List[string]
        if ($null -ne $texts) {
            $seen = 0
            foreach ($textControl in $texts) {
                if ($seen -ge 350) { break }
                $seen += 1
                $kind = ''
                try { $kind = [string]$textControl.Current.ControlType.ProgrammaticName } catch { continue }
                if ($kind -ne 'ControlType.Text' -and $kind -ne 'ControlType.Hyperlink') { continue }
                $part = Get-SafeCurrentString -Element $textControl -PropertyName 'Name'
                if ($part -eq '') { continue }
                foreach ($line in ($part -split '\r?\n')) {
                    $line = Get-SanitizedBodyText -Text $line
                    if ($line -ne '' -and -not $parts.Contains($line)) { $null = $parts.Add($line) }
                }
            }
        }
        if ($parts.Count -eq 0 -and $name -ne '' -and $name -notmatch '^(邮件正文|Message body|邮件内容|Document)$') {
            $null = $parts.Add($name)
        }
        if ($parts.Count -eq 0) { continue }
        # Inline links can be exposed as separate controls with no punctuation.
        # A space keeps a sentence in one piece while the summariser still uses
        # punctuation to find sentence boundaries.
        $body = Get-SanitizedBodyText -Text (@($parts.ToArray()) -join ' ')
        if ($body.Length -lt 8) { continue }
        if ($automationId -match 'UniqueMessageBody' -or $name -match 'UniqueMessageBody') {
            $null = $preferred.Add($body)
        } else {
            $null = $fallback.Add($body)
        }
    }
    if ($preferred.Count -gt 0) { return $preferred[0] }
    if ($fallback.Count -gt 0) { return $fallback[0] }
    return ''
}

function Get-OutlookDocumentBodyText {
    param([string]$DocumentText, [string]$Subject, [string]$Sender)
    if ([string]::IsNullOrWhiteSpace($DocumentText) -or [string]::IsNullOrWhiteSpace($Subject)) { return '' }
    $rawLines = @($DocumentText -split '\r?\n')
    $cleanSubject = Get-SanitizedText -Text $Subject -MaxLength 500
    $cleanSender = Get-SanitizedText -Text $Sender -MaxLength 300
    $titleIndex = -1
    for ($i = $rawLines.Count - 1; $i -ge 0; $i--) {
        $candidateTitle = Get-SanitizedText -Text ([string]$rawLines[$i]) -MaxLength 500
        if ($candidateTitle -eq $cleanSubject) { $titleIndex = $i; break }
    }
    if ($titleIndex -lt 0) { return '' }

    # Reading pane chrome is localized. Only omit exact labels; keep all
    # substantive paragraphs, including sentence fragments split by inline
    # links. The full TextPattern text keeps those link words in place.
    $exactLabels = @{
        '回应' = $true; '答复' = $true; '全部答复' = $true; '转发' = $true
        '更多消息操作' = $true; '应用' = $true; '回复' = $true; '再发送' = $true
        '标记为未读' = $true; '标记此邮件' = $true; '让此邮件保持在文件夹顶部' = $true
        '删除' = $true; '存档' = $true; '暂缓' = $true; '分类' = $true; '移动到' = $true
        '赞' = $true; '庆祝' = $true; '心' = $true; '大笑' = $true; '惊讶' = $true
        '悲伤' = $true; '愤怒' = $true; 'Reply' = $true; 'Reply all' = $true
        'Forward' = $true; 'Like' = $true; 'More message actions' = $true
    }
    $prefixLabels = @(
        '此消息的语言为', '翻译至', '始终不翻译', '欢迎返回到新版 Outlook',
        'See this post in context', 'Change your forum digest preferences', '邮件操作'
    )
    $bodyLines = New-Object System.Collections.Generic.List[string]
    $skipNext = 0
    $started = $false
    for ($i = $titleIndex + 1; $i -lt $rawLines.Count; $i++) {
        $line = Get-SanitizedBodyText -Text ([string]$rawLines[$i]) -MaxLength 12000
        if ($line -eq '') { continue }
        if ($line -match '^\d+$') { continue }
        if ($line -match '^(收件人|抄送|发件人|收件者|副本|寄件者)\s*[:：]\s*$') { $skipNext = 1; continue }
        if ($skipNext -gt 0) { $skipNext = 0; continue }
        if ($cleanSender -ne '' -and ($line -eq $cleanSender -or $line -match ('^' + [regex]::Escape($cleanSender) + '\s*<'))) { continue }
        if ($line -match '^[^<>]{1,160}<[^<>@\s]+@[^<>\s]+>$') { continue }
        if ($line -match '^(周[一二三四五六日天]|星期[一二三四五六日天]|今天|昨天|前天)?\s*\d{4}[/-]\d{1,2}[/-]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?$') { continue }
        if ($exactLabels.ContainsKey($line)) {
            if ($started -and ($line -in @('答复', '全部答复', '转发', '回应', 'Reply', 'Reply all', 'Forward'))) { break }
            continue
        }
        $skipPrefix = $false
        foreach ($prefix in $prefixLabels) { if ($line.StartsWith($prefix)) { $skipPrefix = $true; break } }
        if ($skipPrefix) {
            if ($started -and ($line.StartsWith('欢迎返回到新版 Outlook') -or $line.StartsWith('See this post in context') -or $line.StartsWith('Change your forum digest preferences'))) { break }
            continue
        }
        $started = $true
        $bodyLines.Add($line) | Out-Null
    }
    if ($bodyLines.Count -eq 0) { return '' }
    # Forum notifications and forwarded newsletters often put a breadcrumb,
    # repeated title and "by author" line before the actual message. Drop that
    # short preamble when a normal salutation is present shortly below it.
    $greeting = '^(?:(?:hi|hello|dear|greetings|good\s+(?:morning|afternoon|evening))\b|(?:亲爱的|同学们|老师们|各位|尊敬的))'
    $preamble = -1
    for ($i = 0; $i -lt [Math]::Min($bodyLines.Count, 10); $i++) {
        $trimmedLine = ([string]$bodyLines[$i]).TrimStart()
        if ($trimmedLine -match $greeting) { $preamble = $i; break }
    }
    if ($preamble -gt 0) {
        for ($i = $preamble - 1; $i -ge 0; $i--) { $bodyLines.RemoveAt($i) }
    }
    return Get-SanitizedBodyText -Text ($bodyLines.ToArray() -join "`n") -MaxLength 12000
}

function ConvertFrom-OutlookListItem {
    param($Item, [datetime]$Now)
    $fields = @(Get-ItemFields -Item $Item)
    if ($fields.Count -eq 0) { return $null }

    $unread = $false
    $hasAttachment = $false
    foreach ($propertyName in @('ItemStatus', 'HelpText')) {
        $meta = Get-SafeCurrentString -Element $Item -PropertyName $propertyName
        if ($meta -eq '') { continue }
        if (Test-UnreadLabel $meta) { $unread = $true }
        if (Test-AttachmentLabel $meta) { $hasAttachment = $true }
    }

    $clean = New-Object System.Collections.Generic.List[string]
    foreach ($field in $fields) {
        if (Test-UnreadLabel $field) {
            $unread = $true
            continue
        }
        if (Test-AttachmentLabel $field) {
            $hasAttachment = $true
            continue
        }
        $stripped = $field -replace '^(unread|未读|未讀)\s*[,:：\-]\s*', ''
        if ($stripped -ne $field) {
            $unread = $true
            $field = $stripped.Trim()
        }
        if ($field -ne '') {
            $field = Get-SanitizedText -Text $field -MaxLength 600
            if ($field -ne '' -and -not $clean.Contains($field)) { $null = $clean.Add($field) }
        }
    }
    if ($clean.Count -eq 0) { return $null }

    # The timestamp is normally the last field. Prefer a field that parses;
    # if none parses, retain a timestamp-looking field as receivedText so the
    # caller can include the message with receivedAt:null rather than drop it.
    $parsedDate = $null
    $parsedIndex = -1
    $fallbackText = ''
    $fallbackIndex = -1
    for ($i = $clean.Count - 1; $i -ge 0; $i -= 1) {
        $field = $clean[$i]
        $parsed = ConvertFrom-OutlookTimeText -Text $field -Now $Now
        if ($null -ne $parsed) {
            $parsedDate = $parsed
            $parsedIndex = $i
            break
        }
        if ($fallbackIndex -lt 0 -and (Test-LooksLikeTimestamp $field)) {
            $fallbackText = $field
            $fallbackIndex = $i
        }
    }
    if ($null -eq $parsedDate) {
        if ($fallbackIndex -lt 0) { return $null }
    }

    $timestampIndex = $parsedIndex
    $receivedText = ''
    if ($null -ne $parsedDate) {
        $receivedText = $clean[$parsedIndex]
    } else {
        $timestampIndex = $fallbackIndex
        $receivedText = $fallbackText
    }

    $content = New-Object System.Collections.Generic.List[string]
    for ($i = 0; $i -lt $clean.Count; $i += 1) {
        if ($i -ne $timestampIndex) { $null = $content.Add($clean[$i]) }
    }
    if ($content.Count -eq 0) { return $null }

    $sender = ''
    $subject = ''
    if ($content.Count -ge 1) { $sender = Get-SanitizedText -Text $content[0] -MaxLength 300 }
    if ($content.Count -ge 2) { $subject = Get-SanitizedText -Text $content[1] -MaxLength 500 }
    $previewParts = New-Object System.Collections.Generic.List[string]
    if ($content.Count -ge 3) {
        for ($i = 2; $i -lt $content.Count; $i += 1) { $null = $previewParts.Add($content[$i]) }
    }
    $preview = Get-SanitizedText -Text ($previewParts -join ' ') -MaxLength 1000
    $receivedText = Get-SanitizedText -Text $receivedText -MaxLength 160

    $receivedAt = $null
    if ($null -ne $parsedDate) {
        $receivedAt = $parsedDate.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", $script:Invariant)
    }
    return [pscustomobject]@{
        Sender = $sender
        Subject = $subject
        Preview = $preview
        ReceivedAt = $receivedAt
        ReceivedText = $receivedText
        Date = $parsedDate
        Unread = $unread
        HasAttachment = $hasAttachment
    }
}

function Get-StringSha1Short {
    param([string]$Text)
    $sha = [System.Security.Cryptography.SHA1]::Create()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
        $hash = $sha.ComputeHash($bytes)
        return ([System.BitConverter]::ToString($hash).Replace('-', '').ToLowerInvariant().Substring(0, 16))
    } finally {
        $sha.Dispose()
    }
}

# ---------------------------------------------------------------------------
# Main read-only flow
# ---------------------------------------------------------------------------

try {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [Console]::OutputEncoding = $utf8
    $OutputEncoding = $utf8

    $Now = Get-Date
    $HasRangeStart = $RangeStartMs -gt 0
    $HasRangeEnd = $RangeEndMs -gt 0
    if ($HasRangeStart -ne $HasRangeEnd) {
        Write-OutlookJson ([ordered]@{ ok = $false; code = 'OUTLOOK_READ_FAILED'; message = 'Both RangeStartMs and RangeEndMs are required for a historical digest.' })
        exit 0
    }
    $ExplicitRange = $HasRangeStart -and $HasRangeEnd
    if ($ExplicitRange -and $RangeEndMs -le $RangeStartMs) {
        Write-OutlookJson ([ordered]@{ ok = $false; code = 'OUTLOOK_READ_FAILED'; message = 'The historical digest end must be after its start.' })
        exit 0
    }
    if ($ExplicitRange) {
        $WindowStart = [DateTimeOffset]::FromUnixTimeMilliseconds($RangeStartMs).LocalDateTime
        $WindowEnd = [DateTimeOffset]::FromUnixTimeMilliseconds($RangeEndMs).LocalDateTime
    } else {
        $WindowStart = $Now.AddHours(-$WindowHours)
        $WindowEnd = $null
    }

    $outlookProcesses = @(Get-Process -Name 'olk' -ErrorAction SilentlyContinue)
    if ($outlookProcesses.Count -eq 0) {
        # Only claim "not installed" when the app package query conclusively
        # succeeds and finds nothing. Unknown states are transient/unavailable.
        $packageState = 'unknown'
        try {
            $packages = @(Get-AppxPackage -Name 'Microsoft.OutlookForWindows' -ErrorAction Stop)
            if ($packages.Count -gt 0) { $packageState = 'installed' } else { $packageState = 'missing' }
        } catch {
            $packageState = 'unknown'
        }
        if ($packageState -eq 'missing') {
            Write-OutlookJson ([ordered]@{ ok = $false; code = 'OUTLOOK_NOT_INSTALLED'; message = 'New Outlook for Windows is not installed for this user.' })
        } else {
            Write-OutlookJson ([ordered]@{ ok = $false; code = 'OUTLOOK_UNAVAILABLE'; message = 'New Outlook is not running.' })
        }
        exit 0
    }

    Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop
    Add-Type -AssemblyName UIAutomationTypes -ErrorAction Stop

    $automation = [System.Windows.Automation.AutomationElement]
    $treeScope = [System.Windows.Automation.TreeScope]
    $controlType = [System.Windows.Automation.ControlType]
    $script:ListItemCondition = New-Object System.Windows.Automation.PropertyCondition($automation::ControlTypeProperty, $controlType::ListItem)
    $script:TextControlCondition = New-Object System.Windows.Automation.PropertyCondition($automation::ControlTypeProperty, $controlType::Text)
    $listCondition = New-Object System.Windows.Automation.PropertyCondition($automation::ControlTypeProperty, $controlType::List)

    $olkPids = @{}
    foreach ($process in $outlookProcesses) {
        try { $olkPids[[int]$process.Id] = $true } catch { }
    }

    # Top-level windows can be exposed with various control types by WinUI and
    # WebView hosts, so identify them by root-child ownership and visibility.
    $rootChildren = $automation::RootElement.FindAll($treeScope::Children, [System.Windows.Automation.Condition]::TrueCondition)
    $bestWindow = $null
    $bestTitleBonus = -1
    $bestArea = 0.0
    foreach ($window in $rootChildren) {
        $ownerPid = -1
        try { $ownerPid = [int]$window.Current.ProcessId } catch { continue }
        if (-not $olkPids.ContainsKey($ownerPid)) { continue }
        try { if ([bool]$window.Current.IsOffscreen) { continue } } catch { continue }
        $area = 0.0
        try {
            $rect = $window.Current.BoundingRectangle
            if ($rect.IsEmpty) { continue }
            $width = [double]$rect.Width
            $height = [double]$rect.Height
            if ($width -le 1 -or $height -le 1) { continue }
            $area = $width * $height
        } catch { continue }
        $title = Get-SafeCurrentString -Element $window -PropertyName 'Name'
        $titleBonus = 0
        if ($title -match 'Outlook|邮件|郵件|信箱|mail') { $titleBonus = 1 }
        if (($titleBonus -gt $bestTitleBonus) -or ($titleBonus -eq $bestTitleBonus -and $area -gt $bestArea)) {
            $bestWindow = $window
            $bestTitleBonus = $titleBonus
            $bestArea = $area
        }
    }
    if ($null -eq $bestWindow) {
        Write-OutlookJson ([ordered]@{ ok = $false; code = 'OUTLOOK_UNAVAILABLE'; message = 'New Outlook is running but no accessible top-level window was found.' })
        exit 0
    }

    $listElements = $null
    try {
        $listElements = $bestWindow.FindAll($treeScope::Descendants, $listCondition)
    } catch {
        throw
    }

    $candidates = New-Object System.Collections.Generic.List[object]
    foreach ($list in $listElements) {
        $listName = Get-SanitizedText -Text (Get-SafeCurrentString -Element $list -PropertyName 'Name') -MaxLength 160
        $isHint = ($listName -match 'message\s*list|mail\s*list|mailbox|inbox|messages|邮件列表|郵件列表|邮件|郵件|收件箱|收件匣|信箱')
        $isNegative = ($listName -match 'calendar|agenda|日程|日历|日曆|calendar|folder|文件夹|資料夾|navigation|导航|设置|设置|settings|accounts?|账户|帐户|contacts?|联系人|to.?do|待办')
        if ($isNegative -and -not $isHint) { continue }

        $items = $list.FindAll($treeScope::Children, $script:ListItemCondition)
        if ($items.Count -eq 0) {
            $items = $list.FindAll($treeScope::Descendants, $script:ListItemCondition)
        }
        $totalItems = $items.Count
        $records = New-Object System.Collections.Generic.List[object]
        foreach ($item in $items) {
            $record = ConvertFrom-OutlookListItem -Item $item -Now $Now
            if ($null -ne $record) {
                $record | Add-Member -NotePropertyName SourceElement -NotePropertyValue $item -Force
                $null = $records.Add($record)
            }
        }
        $score = 0
        if ($records.Count -gt 0) {
            $score = $records.Count * 100 + $totalItems
            if ($isHint) { $score += 1000000 }
        }
        $null = $candidates.Add([pscustomobject]@{
            ListName = $listName
            Hint = $isHint
            Total = $totalItems
            Records = $records
            Score = $score
            Items = $items
        })
    }

    $withRecords = @($candidates | Where-Object { $_.Records.Count -gt 0 } | Sort-Object -Property Score -Descending)
    $chosen = $null
    if ($withRecords.Count -gt 0) {
        $chosen = $withRecords[0]
    } else {
        # New Outlook often exposes rows only through the window document's
        # line-oriented text. Prefer a named, non-empty mailbox list; its rows
        # are still selected through the matching ListItem elements below.
        foreach ($candidate in $candidates) {
            if ($candidate.Total -le 0) { continue }
            if ($null -eq $chosen -or ($candidate.Hint -and -not $chosen.Hint) -or (($candidate.Hint -eq $chosen.Hint) -and $candidate.Total -gt $chosen.Total)) {
                $chosen = $candidate
            }
        }
        if ($null -ne $chosen) {
            $documentRows = @(Get-OutlookDocumentRows -Root $bestWindow -Items $chosen.Items -Now $Now)
            if ($documentRows.Count -gt 0) {
                $chosen.Records = $documentRows
            }
        }
    }
    if ($null -eq $chosen) {
        # A named mail list that exposes zero rows is a legitimate empty inbox.
        $emptyHintLists = @($candidates | Where-Object { $_.Hint -and $_.Total -eq 0 } | Sort-Object -Property Hint -Descending)
        if ($emptyHintLists.Count -gt 0) {
            Write-OutlookJson ([ordered]@{ ok = $true; messages = @(); warnings = @() })
            exit 0
        }
        $nonEmptyHint = @($candidates | Where-Object { $_.Hint -and $_.Total -gt 0 })
        if ($nonEmptyHint.Count -gt 0) {
            Write-OutlookJson ([ordered]@{ ok = $false; code = 'OUTLOOK_READ_FAILED'; message = 'The Outlook mailbox list was found but its rows could not be read.' })
        } else {
            Write-OutlookJson ([ordered]@{ ok = $false; code = 'OUTLOOK_UNAVAILABLE'; message = 'No accessible Outlook mailbox list was found. The app may still be loading or showing another view.' })
        }
        exit 0
    }

    $messages = New-Object System.Collections.Generic.List[object]
    $usedIds = @{}
    foreach ($record in $chosen.Records) {
        if ($null -eq $record.Date) {
            if ($ExplicitRange) { continue }
        } else {
            if ($record.Date -lt $WindowStart) { continue }
            if ($ExplicitRange -and $record.Date -ge $WindowEnd) { continue }
        }
        $key = [string]$record.Sender + [char]31 + [string]$record.Subject + [char]31 + [string]$record.ReceivedText + [char]31 + [string]$record.Preview
        $baseId = 'outlook-' + (Get-StringSha1Short -Text $key)
        $occurrence = 1
        if ($usedIds.ContainsKey($baseId)) { $occurrence = [int]$usedIds[$baseId] + 1 }
        $usedIds[$baseId] = $occurrence
        $id = $baseId
        if ($occurrence -gt 1) { $id = $baseId + '-' + [string]$occurrence }

        $output = [ordered]@{
            id = $id
            sender = [string]$record.Sender
            subject = [string]$record.Subject
            receivedAt = $record.ReceivedAt
            preview = [string]$record.Preview
            unread = [bool]$record.Unread
        }
        if ($null -eq $record.Date) {
            $output['receivedAt'] = $null
            if ([string]$record.ReceivedText -ne '') { $output['receivedText'] = [string]$record.ReceivedText }
        }
        if ([bool]$record.HasAttachment) { $output['hasAttachment'] = $true }
        # Selecting a list row is the only UI mutation. It exposes the full
        # visible reading-pane body for the digest; no message data is sent,
        # deleted, moved, or marked as read.
        $body = ''
        if ($null -ne $record.SourceElement) {
            try {
                $selection = $record.SourceElement.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
                $selection.Select()
                Start-Sleep -Milliseconds 320
                $selectedDocumentText = Get-OutlookDocumentText -Root $bestWindow
                $body = Get-OutlookDocumentBodyText -DocumentText $selectedDocumentText -Subject ([string]$record.Subject) -Sender ([string]$record.Sender)
                if ($body.Length -lt 8) { $body = Get-ReadingPaneBodyText -Root $bestWindow }
            } catch {
                $body = ''
            }
        }
        if ($body -ne '') {
            $output['body'] = $body
        } else {
            $output['bodyUnavailable'] = $true
        }
        $null = $messages.Add($output)
        if ($messages.Count -ge $MaxMessages) { break }
    }

    Write-OutlookJson ([ordered]@{
        ok = $true
        messages = @($messages.ToArray())
        warnings = @()
    })
    exit 0
} catch {
    $safeMessage = Get-SanitizedText -Text ([string]$_.Exception.Message) -MaxLength 240
    try {
        Write-OutlookJson ([ordered]@{
            ok = $false
            code = 'OUTLOOK_READ_FAILED'
            message = ('Outlook UI Automation read failed: ' + $safeMessage)
        })
    } catch {
        # If even JSON serialization failed there is no safe structured reply.
    }
    exit 0
}
