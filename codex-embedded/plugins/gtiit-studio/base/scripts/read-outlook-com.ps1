# Read-only Outlook classic COM inbox reader.
# It only attaches to an already-running classic Outlook process; it never
# creates a new Outlook instance, sends mail, changes read state, or saves bodies.
param(
  [ValidateRange(1, 100)][int]$MaxMessages = 30,
  [ValidateRange(1, 168)][int]$WindowHours = 24,
  [ValidateRange(0, 9999999999999)][long]$RangeStartMs = 0,
  [ValidateRange(0, 9999999999999)][long]$RangeEndMs = 0
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Send-Result([hashtable]$Payload) {
  [Console]::Out.WriteLine(($Payload | ConvertTo-Json -Depth 6 -Compress))
  exit 0
}

function Limit-Text([AllowNull()]$Value, [int]$Max) {
  if ($null -eq $Value) { return '' }
  $text = [string]$Value
  $text = [regex]::Replace($text, '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+', ' ')
  $text = [regex]::Replace($text, '\s+', ' ').Trim()
  if ($text.Length -gt $Max) { return $text.Substring(0, $Max) }
  return $text
}

try {
  $app = $null
  try {
    # GetActiveObject never starts Outlook. New Outlook does not publish this COM object.
    $app = [System.Runtime.InteropServices.Marshal]::GetActiveObject('Outlook.Application')
  } catch {
    Send-Result @{ ok = $false; code = 'OUTLOOK_UNAVAILABLE'; message = 'Classic Outlook is not running; the UIA fallback can read new Outlook.' }
  }
  if ($null -eq $app) {
    Send-Result @{ ok = $false; code = 'OUTLOOK_UNAVAILABLE'; message = 'Classic Outlook is not running; the UIA fallback can read new Outlook.' }
  }
  $namespace = $app.GetNamespace('MAPI')
  $inbox = $namespace.GetDefaultFolder(6)
  $items = $inbox.Items
  $items.Sort('[ReceivedTime]', $true)
  $now = Get-Date
  $hasRangeStart = $RangeStartMs -gt 0
  $hasRangeEnd = $RangeEndMs -gt 0
  if ($hasRangeStart -ne $hasRangeEnd -or ($hasRangeStart -and $RangeEndMs -le $RangeStartMs)) {
    Send-Result @{ ok = $false; code = 'OUTLOOK_READ_FAILED'; message = 'The historical digest needs a valid start and end time.' }
  }
  $explicitRange = $hasRangeStart -and $hasRangeEnd
  $cutoff = if ($explicitRange) { [DateTimeOffset]::FromUnixTimeMilliseconds($RangeStartMs).LocalDateTime } else { $now.AddHours(-1 * $WindowHours) }
  $until = if ($explicitRange) { [DateTimeOffset]::FromUnixTimeMilliseconds($RangeEndMs).LocalDateTime } else { $now.AddMinutes(5) }
  $messages = New-Object System.Collections.ArrayList
  $warnings = New-Object System.Collections.ArrayList
  $total = $items.Count
  for ($index = 1; $index -le $total -and $messages.Count -lt $MaxMessages; $index++) {
    $item = $null
    try { $item = $items.Item($index) } catch { break }
    try {
      $received = [datetime]$item.ReceivedTime
      if ($received -lt $cutoff) { break }
      if ($received -ge $until) { continue }
      $id = Limit-Text $item.EntryID 256
      if (-not $id) { $id = 'classic-' + $index }
      $sender = Limit-Text $item.SenderName 200
      if (-not $sender) { try { $sender = Limit-Text $item.SenderEmailAddress 200 } catch {} }
      $subject = Limit-Text $item.Subject 300
      $body = ''
      try { $body = Limit-Text $item.Body 12000 } catch { $body = '' }
      if (-not $body) {
        try {
          $html = [string]$item.HTMLBody
          if ($html) {
            $html = [regex]::Replace($html, '(?is)<(script|style)[^>]*>.*?</\1>', ' ')
            $html = [regex]::Replace($html, '(?i)<br\s*/?>|</p>|</div>|</tr>|</li>', "`n")
            $body = Limit-Text ([System.Net.WebUtility]::HtmlDecode([regex]::Replace($html, '<[^>]+>', ' '))) 12000
          }
        } catch { $body = '' }
      }
      $preview = Limit-Text $body 240
      $unread = $false
      try { $unread = [bool]$item.UnRead } catch {}
      $hasAttachment = $false
      try { $hasAttachment = $item.Attachments.Count -gt 0 } catch {}
      $entry = @{
        id = $id
        sender = $sender
        subject = $subject
        receivedAt = $received.ToUniversalTime().ToString('o')
        receivedText = $received.ToString('yyyy-MM-dd HH:mm')
        preview = $preview
        unread = $unread
        hasAttachment = $hasAttachment
      }
      if ($body) { $entry.body = $body } else { $entry.bodyUnavailable = $true }
      [void]$messages.Add($entry)
    } catch {
      [void]$warnings.Add('One classic Outlook item could not be read and was skipped.')
    } finally {
      if ($null -ne $item) {
        try { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($item) } catch {}
      }
    }
  }
  Send-Result @{ ok = $true; reader = 'classic'; messages = @($messages); warnings = @($warnings) }
} catch {
  Send-Result @{ ok = $false; code = 'OUTLOOK_READ_FAILED'; message = 'Classic Outlook COM read failed; the UIA fallback can still be tried.' }
}
