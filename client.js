window.__ModuleLoader__.load({
  id: 'dsh-gtiit-moodle',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // Visual polish layered over the base rules above: the same selectors,
    // declared later, so these win without rewriting the block.
    const STYLE_OVERRIDES = [
      '.dsh-gtiit{font-size:13px;line-height:1.55;letter-spacing:.005em}',
      '.dsh-gtiit-header{padding:20px 24px 12px;gap:12px}',
      '.dsh-gtiit-title{font-size:16px;font-weight:650;letter-spacing:-.01em;line-height:1.3}',
      '.dsh-gtiit-sub{font-size:11.5px;letter-spacing:.01em}',
      '.dsh-gtiit-user{font-size:11.5px;padding:3px 10px;border-radius:999px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);max-width:240px}',
      '.dsh-gtiit-tabs{display:inline-flex;gap:2px;margin:0 24px 16px;padding:3px;border-radius:10px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);align-self:flex-start}',
      '.dsh-gtiit-tab{padding:5px 14px;border-radius:8px;font-size:12px;transition:background .14s ease,color .14s ease}',
      '.dsh-gtiit-tab.is-active{background:var(--dsw-alias-bg-base);font-weight:600;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-body{padding:2px 24px 32px}',
      '.dsh-gtiit-body::-webkit-scrollbar{width:10px}',
      '.dsh-gtiit-body::-webkit-scrollbar-track{background:transparent}',
      '.dsh-gtiit-body::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:999px;border:3px solid transparent;background-clip:content-box}',
      '.dsh-gtiit-body::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-label-secondary);background-clip:content-box;border:3px solid transparent}',
      '.dsh-gtiit-btn{height:28px;padding:0 12px;border-radius:8px;font-size:12px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;gap:4px;transition:background .14s ease,border-color .14s ease,color .14s ease}',
      '.dsh-gtiit-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-btn-sm{height:24px;padding:0 9px;font-size:11px;border-radius:7px}',
      '.dsh-gtiit-btn-primary{font-weight:600}',
      '.dsh-gtiit-hint{font-size:11.5px;line-height:1.65}',
      '.dsh-gtiit-error{font-size:11.5px;line-height:1.6}',
      '.dsh-gtiit-notice{margin:0 24px 12px;padding:9px 12px;border-radius:10px;font-size:11.5px;line-height:1.5}',
      '.dsh-gtiit-group{margin-bottom:20px}',
      '.dsh-gtiit-group-head{padding:7px 8px;margin-left:-8px;border-radius:8px;font-size:11.5px;letter-spacing:.04em;transition:background .14s ease}',
      '.dsh-gtiit-group-head:hover{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-group-name{font-weight:600}',
      '.dsh-gtiit-group-count{font-size:10.5px;padding:1px 7px;border-radius:999px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-group-body{padding-top:8px}',
      '.dsh-gtiit-course{border-radius:12px;margin-bottom:8px;transition:border-color .14s ease}',
      '.dsh-gtiit-course:hover{border-color:var(--dsw-alias-border-l2)}',
      '.dsh-gtiit-course-head{padding:11px 14px;gap:10px;border-radius:12px}',
      '.dsh-gtiit-course-name{font-size:13.5px;font-weight:500}',
      '.dsh-gtiit-chevron{width:14px;font-size:11px;transition:transform .16s ease}',
      '.dsh-gtiit-course-body{padding:2px 14px 14px 34px}',
      '.dsh-gtiit-section{margin-top:16px}',
      '.dsh-gtiit-section-name{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:8px;opacity:.9}',
      '.dsh-gtiit-module{padding:6px 0}',
      '.dsh-gtiit-module-head{gap:9px}',
      '.dsh-gtiit-tag{font-size:9.5px;font-weight:600;letter-spacing:.03em;padding:1px 7px;border-radius:6px}',
      '.dsh-gtiit-module-name{font-size:12.5px;line-height:1.5}',
      '.dsh-gtiit-files{gap:0;margin:2px 0 4px 10px}',
      '.dsh-gtiit-file{padding:3px 8px;margin-left:-8px;border-radius:7px;transition:background .12s ease}',
      '.dsh-gtiit-file:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-file-name{font-size:12px}',
      '.dsh-gtiit-file-size{font-size:10.5px;opacity:.85}',
      '.dsh-gtiit-cat{font-size:9.5px;font-weight:600;padding:0 5px;border-radius:5px;letter-spacing:.02em}',
      '.dsh-gtiit-cats{gap:7px;margin:2px 0 12px}',
      '.dsh-gtiit-chip{padding:3px 11px;font-size:11px;border-radius:999px;transition:background .14s ease,border-color .14s ease,color .14s ease}',
      '.dsh-gtiit-chip:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-day{margin-bottom:22px}',
      '.dsh-gtiit-day-head{font-size:11px;letter-spacing:.05em;padding-bottom:7px;margin-bottom:2px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-event{padding:9px 0;gap:12px;align-items:flex-start}',
      '.dsh-gtiit-event-time{width:46px;font-size:11.5px;padding-top:2px}',
      '.dsh-gtiit-event-name{font-size:13px;line-height:1.5}',
      '.dsh-gtiit-event-meta{font-size:10.5px;margin-top:3px}',
      '.dsh-gtiit-addevent{padding:12px;border-radius:12px;gap:8px}',
      '.dsh-gtiit-event-ignore,.dsh-gtiit-event-del{opacity:.55;transition:opacity .14s ease,color .14s ease,border-color .14s ease}',
      '.dsh-gtiit-event:hover .dsh-gtiit-event-ignore,.dsh-gtiit-event:hover .dsh-gtiit-event-del{opacity:1}',
      '.dsh-gtiit-input{height:32px;padding:0 11px;border-radius:9px;font-size:12.5px;transition:border-color .14s ease,background .14s ease}',
      '.dsh-gtiit-login{padding-top:7vh}',
      '.gtiit-inline-browser{display:flex;flex:0 1 48%;min-width:320px;min-height:0;flex-direction:column;border-left:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
      '.gtiit-inline-browser-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:12px}',
      '.gtiit-inline-browser-address{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}',
      '.gtiit-inline-browser-host{display:flex;flex:1;min-height:0}',
      '@container (max-width:760px){.gtiit-inline-browser{flex-basis:45%;min-width:280px}}',
      '.dsh-gtiit-card{padding:24px;border-radius:14px;gap:14px;max-width:370px}',
      '.dsh-gtiit-card-title{font-size:15px;font-weight:650}',
      '.dsh-gtiit-setting{padding:16px;border-radius:12px;gap:11px}',
      '.dsh-gtiit-setting-path{font-size:11.5px;padding:8px 10px;border-radius:8px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}',
      '.dsh-gtiit-setting-label{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}',
      '.dsh-gtiit-selbar{padding:12px 24px;font-size:12px}',
      '.dsh-gtiit-dlbar{margin:0 24px 12px;padding:10px 12px;border-radius:10px;font-size:11.5px}',
      '.dsh-gtiit-empty{padding:56px 0;font-size:12.5px;line-height:1.7}',
      '.dsh-gtiit-login-links{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.dsh-gtiit-link{color:var(--dsw-alias-brand-primary);text-decoration:none;font-size:11.5px}',
      '.dsh-gtiit-link:hover{text-decoration:underline}',
      '.dsh-gtiit-linkbtn{appearance:none;border:0;outline:0;box-shadow:none;background:transparent;margin:0;padding:0;font:inherit;font-size:12px;color:var(--dsw-alias-brand-primary);text-align:left;cursor:pointer}',
      '.dsh-gtiit-linkbtn:hover:not(:disabled){text-decoration:underline;text-underline-offset:2px}',
      '.dsh-gtiit-linkbtn:disabled{opacity:.55;cursor:default}',
      '.dsh-gtiit-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin-bottom:14px}',
      '.dsh-gtiit-stat{padding:12px 14px;border-radius:12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-stat-number{font-size:21px;font-weight:650;line-height:1.25;font-variant-numeric:tabular-nums}',
      '.dsh-gtiit-stat-label{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:3px}',
      '.dsh-gtiit-panel{padding:14px;border-radius:12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);margin-bottom:10px}',
      '.dsh-gtiit-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.dsh-gtiit-stack{display:flex;flex-direction:column;gap:6px}',
      '.dsh-gtiit-textarea{width:100%;box-sizing:border-box;min-height:110px;resize:vertical;padding:10px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.55}',
      '.dsh-gtiit-textarea:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-checkline{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-select{height:30px;padding:0 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;max-width:100%}',
      '.dsh-gtiit-pill{display:inline-flex;align-items:center;border-radius:999px;padding:1px 7px;font-size:10px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-pill.high{color:var(--dsw-alias-state-error-primary);border-color:currentColor}',
      '.dsh-gtiit-pill.medium{color:var(--dsw-alias-state-warn-primary);border-color:currentColor}',
      '.dsh-gtiit-muted{font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.55}',
      '.dsh-gtiit-banner{margin:0 24px 10px;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-state-warn-primary);background:var(--dsw-alias-bg-layer-1);font-size:12px;display:flex;gap:8px;align-items:center;justify-content:space-between}',
      '.dsh-gtiit-list{display:flex;flex-direction:column;gap:6px}',
      '.dsh-gtiit-item{padding:8px 10px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-item-title{font-size:12.5px;font-weight:550;line-height:1.45;word-break:break-word}',
      '.dsh-gtiit-item-meta{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:3px;line-height:1.5;word-break:break-word}',
      '.dsh-gtiit-details{margin-top:8px}',
      '.dsh-gtiit-details summary{cursor:pointer;font-size:11px;color:var(--dsw-alias-label-secondary);padding:4px 0}',
      '.dsh-gtiit-inline-input{flex:1 1 150px;min-width:0;height:28px;font-size:11.5px}',
      '.dsh-gtiit-tab-count{font-size:10px;margin-left:3px;opacity:.9}',
      '.dsh-gtiit-jumplink{color:inherit;text-decoration:none}',
      '.dsh-gtiit-jumplink:hover{color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px}',
      '.dsh-gtiit-file-link{appearance:none;border:0;background:transparent;margin:0;padding:0;font:inherit;color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-gtiit-file-link:hover:not(:disabled){color:var(--dsw-alias-brand-primary);text-decoration:underline}',
      '.dsh-gtiit-file-link:disabled{opacity:.55;cursor:default}',
      '.dsh-gtiit-expand-link{appearance:none;border:0;outline:0;box-shadow:none;background:transparent;margin:0;padding:2px 0;font:inherit;font-size:12px;font-weight:400;color:var(--dsw-alias-label-secondary);text-decoration:underline;text-underline-offset:2px;cursor:pointer;white-space:nowrap}',
      '.dsh-gtiit-expand-link:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-evidence{margin-top:7px;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:1.6}',
      '.dsh-gtiit-evidence-label{font-weight:650;font-size:12px;margin-top:6px}',
      '.dsh-gtiit-evidence-text{white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto}',
      '.dsh-gtiit-section-title{font-size:11px;font-weight:700;color:var(--dsw-alias-label-secondary);margin:10px 0 2px;padding-bottom:3px;border-bottom:1px solid var(--dsw-alias-border-l1);letter-spacing:.02em}',
      '.dsh-gtiit-section-break{height:1px;background:var(--dsw-alias-border-l2);margin:18px 0 14px}',
      '.dsh-gtiit-event-kind{color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.dsh-gtiit-file{cursor:default}',
      '.dsh-gtiit-header{padding:22px 28px 14px;gap:12px}',
      '.dsh-gtiit-title{font-size:20px;font-weight:700;letter-spacing:-.025em;line-height:1.25}',
      '.dsh-gtiit-sub{font-size:12px}',
      '.dsh-gtiit-tabs{display:flex;flex-wrap:wrap;gap:3px;margin:14px 28px 18px;padding:4px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);align-self:flex-start;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-tab{padding:7px 15px;border-radius:8px;font-size:12.5px;font-weight:500;line-height:1.35}',
      '.dsh-gtiit-tab.is-active{background:var(--dsw-alias-bg-base);font-weight:650;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
      '.dsh-gtiit-body{padding:4px 28px 42px}',
      '.dsh-gtiit-notice{margin:0 28px 12px;padding:11px 14px;border-radius:11px}',
      '.dsh-gtiit-dlbar{margin:0 28px 12px}',
      '.dsh-gtiit-banner{margin:0 28px 14px;padding:12px 15px;border-radius:12px}',
      '.dsh-gtiit-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}',
      '.dsh-gtiit-btn{border-radius:9px;font-weight:550}',
      '.dsh-gtiit-btn-primary{box-shadow:0 1px 2px rgba(0,0,0,.07)}',
      '.dsh-gtiit-hero{display:flex;align-items:flex-start;gap:15px;padding:19px 20px;margin-bottom:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:16px;background:linear-gradient(135deg,var(--dsw-alias-bg-layer-1) 0%,var(--dsw-alias-bg-layer-2) 125%)}',
      '.dsh-gtiit-hero-mark{display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-brand-primary);font-size:17px;font-weight:750;letter-spacing:-.03em}',
      '.dsh-gtiit-hero-main{flex:1 1 auto;min-width:0}',
      '.dsh-gtiit-hero-eyebrow{font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--dsw-alias-brand-primary);margin-bottom:3px}',
      '.dsh-gtiit-hero-title{font-size:18px;font-weight:700;letter-spacing:-.02em;line-height:1.4}',
      '.dsh-gtiit-hero-desc{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary);margin-top:4px}',
      '.dsh-gtiit-hero-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
      '.dsh-gtiit-overview{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin:2px 0 14px}',
      '.dsh-gtiit-overview-title{font-size:15px;font-weight:680;letter-spacing:-.01em}',
      '.dsh-gtiit-overview-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);margin-top:3px;line-height:1.6}',
      '.dsh-gtiit-course-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(245px,1fr));gap:12px}',
      '.dsh-gtiit-course-card{display:flex;flex-direction:column;align-items:stretch;gap:11px;min-height:128px;padding:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:15px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;text-align:left;cursor:pointer;transition:transform .15s ease,border-color .15s ease,box-shadow .15s ease}',
      '.dsh-gtiit-course-card:hover{transform:translateY(-1px);border-color:var(--dsw-alias-brand-primary);box-shadow:0 8px 22px rgba(0,0,0,.10)}',
      '.dsh-gtiit-course-card-top{display:flex;align-items:flex-start;gap:10px;min-width:0}',
      '.dsh-gtiit-course-code{display:inline-flex;align-items:center;justify-content:center;min-width:42px;height:33px;padding:0 6px;flex:none;border-radius:9px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-brand-primary);font-size:10px;font-weight:750;letter-spacing:.02em}',
      '.dsh-gtiit-course-card-title{font-size:13.5px;font-weight:650;line-height:1.5;overflow-wrap:anywhere;letter-spacing:-.005em}',
      '.dsh-gtiit-course-card-meta{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:auto;font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.5}',
      '.dsh-gtiit-course-card-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:9px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-empty-card{padding:42px 24px;border:1px dashed var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);text-align:center}',
      '.dsh-gtiit-empty-title{font-size:15px;font-weight:650;margin-bottom:6px}',
      '.dsh-gtiit-detail-head{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:16px}',
      '.dsh-gtiit-back{height:30px;padding:0 10px;border-radius:9px;font-size:12px;display:inline-flex;align-items:center;gap:4px}',
      '.dsh-gtiit-detail-head-main{flex:1 1 260px;min-width:0}',
      '.dsh-gtiit-detail-title{font-size:19px;font-weight:700;line-height:1.4;letter-spacing:-.02em;overflow-wrap:anywhere}',
      '.dsh-gtiit-detail-meta{font-size:11.5px;color:var(--dsw-alias-label-secondary);margin-top:4px;line-height:1.6}',
      '.dsh-gtiit-file-card{margin-bottom:12px;padding:2px 15px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-file-row{display:flex;align-items:center;gap:11px;padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-file-row:last-child{border-bottom:0}',
      '.dsh-gtiit-file-row-main{display:flex;flex-direction:column;gap:3px;flex:1 1 auto;min-width:0}',
      '.dsh-gtiit-file-row-name{appearance:none;border:0;background:transparent;padding:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;font-weight:600;line-height:1.5;text-align:left;cursor:pointer;overflow-wrap:anywhere}',
      '.dsh-gtiit-file-row-name:hover:not(:disabled){color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px}',
      '.dsh-gtiit-file-row-name:disabled{opacity:.55;cursor:default}',
      '.dsh-gtiit-file-row-meta{display:flex;flex-wrap:wrap;gap:5px;font-size:10.5px;color:var(--dsw-alias-label-secondary);line-height:1.55}',
      '.dsh-gtiit-file-row-actions{display:flex;gap:5px;flex:none;flex-wrap:wrap;justify-content:flex-end}',
      '.dsh-gtiit-chip.is-active{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.dsh-gtiit-catalog-course{margin-bottom:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
      '.dsh-gtiit-catalog-course>summary{display:flex;align-items:center;gap:8px;padding:14px 16px;list-style:none;cursor:pointer;font-size:13.5px;font-weight:650;line-height:1.5;overflow-wrap:anywhere}',
      '.dsh-gtiit-catalog-course>summary::-webkit-details-marker{display:none}',
      '.dsh-gtiit-catalog-course>summary:before{content:"▸";display:inline-block;flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;transition:transform .14s ease}',
      '.dsh-gtiit-catalog-course[open]>summary:before{transform:rotate(90deg)}',
      '.dsh-gtiit-catalog-course>summary:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-catalog-body{padding:2px 16px 15px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-catalog-section{margin-top:13px}',
      '.dsh-gtiit-catalog-section-title{display:flex;align-items:center;gap:8px;padding:5px 0 5px;border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:4px;font-size:10.5px;font-weight:750;letter-spacing:.055em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-catalog-unit{display:flex;align-items:flex-start;gap:9px;margin:1px -8px;padding:6px 8px;border-radius:8px;cursor:pointer;font-size:12.5px;line-height:1.55}',
      '.dsh-gtiit-catalog-unit:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-catalog-unit input{margin:4px 0 0;flex:none;accent-color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-unit-title{flex:1 1 auto;min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-count{font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.dsh-gtiit-filter-card{margin-bottom:14px;padding:13px 15px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-filter-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px}',
      '.dsh-gtiit-filter-title{font-size:12.5px;font-weight:650}',
      '.dsh-gtiit-filter-sub{font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);margin-bottom:8px}',
      '.dsh-gtiit-uploader-grid{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}',
      '.dsh-gtiit-uploader-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-base);font-size:11.5px;line-height:1.55;cursor:pointer;color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-uploader-chip:hover{border-color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-uploader-chip.is-active{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2);font-weight:650}',
      '.dsh-gtiit-uploader-chip input{margin:0;flex:none;accent-color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-setting-title-row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}',
      '.dsh-gtiit-mode-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:10px;margin:4px 0 8px}',
      '.dsh-gtiit-mode-option{display:flex;align-items:flex-start;gap:9px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-base);cursor:pointer;font-size:12px}',
      '.dsh-gtiit-mode-option.is-active{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-mode-option input{margin:2px 0 0;flex:none;accent-color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-mode-option strong{display:block;font-weight:650;line-height:1.5;margin-bottom:2px}',
      '.dsh-gtiit-mode-option small{display:block;font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.6}',
      '.dsh-gtiit-form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}',
      '.dsh-gtiit-form-grid .dsh-gtiit-field{min-width:0}',
      '.dsh-gtiit-status-block{display:flex;flex-direction:column;gap:4px;padding:11px 13px;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}',
      '.dsh-gtiit-status-line{font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dsh-gtiit-inline-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px}',
      '.dsh-gtiit-modal-card{padding:16px 17px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-layer-1);margin-bottom:12px}',
      '.dsh-gtiit-schedule{max-width:920px;margin:0 auto}',
      '.dsh-gtiit-sched-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}',
      '.dsh-gtiit-sched-heading{font-size:17px;font-weight:700;letter-spacing:-.01em}',
      '.dsh-gtiit-sched-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}',
      '.dsh-gtiit-sched-filters{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}',
      '.dsh-gtiit-sched-filter{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-sched-filter .dsh-gtiit-input{height:30px;padding:0 9px;border-radius:8px;font-size:12px;max-width:250px}',
      '.dsh-gtiit-sched-urgent{margin-bottom:16px;padding:14px 16px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:14px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 1px 3px rgba(0,0,0,.04)}',
      '.dsh-gtiit-sched-urgent-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}',
      '.dsh-gtiit-sched-urgent-title{font-size:13px;font-weight:700;color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-sched-urgent-sub{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:2px}',
      '.dsh-gtiit-sched-sweep{font-weight:650}',
      '.dsh-gtiit-sched-urgent-list{display:flex;flex-direction:column;gap:6px}',
      '.dsh-gtiit-sched-urgent-item{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:7px 9px;border-radius:9px;background:var(--dsw-alias-bg-base);font-size:12px}',
      '.dsh-gtiit-sched-urgent-count{flex:none;font-weight:650;color:var(--dsw-alias-state-warn-primary);white-space:nowrap}',
      '.dsh-gtiit-sched-urgent-date{font-size:11px;color:var(--dsw-alias-label-secondary);margin-left:auto;white-space:nowrap}',
      '.dsh-gtiit-sched-group{margin-bottom:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
      '.dsh-gtiit-sched-group-head{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}',
      '.dsh-gtiit-sched-group-title{font-size:12.5px;font-weight:650}',
      '.dsh-gtiit-sched-group-count{font-size:10.5px;color:var(--dsw-alias-label-secondary);padding:1px 7px;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-sched-group-hint{font-size:10.5px;color:var(--dsw-alias-label-secondary);margin-left:auto}',
      '.dsh-gtiit-sched-group-body{display:flex;flex-direction:column}',
      '.dsh-gtiit-sched-row{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);position:relative}',
      '.dsh-gtiit-sched-row:last-child{border-bottom:0}',
      '.dsh-gtiit-sched-row:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-sched-row.is-urgent{box-shadow:inset 3px 0 0 var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-sched-row.is-overdue{box-shadow:inset 3px 0 0 var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-sched-time{flex:0 0 48px;display:flex;flex-direction:column;align-items:flex-start;line-height:1.25}',
      '.dsh-gtiit-sched-clock{font-size:14px;font-weight:650;font-variant-numeric:tabular-nums}',
      '.dsh-gtiit-sched-date{font-size:10.5px;color:var(--dsw-alias-label-secondary);margin-top:2px}',
      '.dsh-gtiit-sched-main{flex:1 1 auto;min-width:0}',
      '.dsh-gtiit-sched-meta{display:flex;gap:5px;flex-wrap:wrap;font-size:10.5px;color:var(--dsw-alias-label-secondary);margin-bottom:2px}',
      '.dsh-gtiit-sched-kind{font-weight:650;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-sched-title{font-size:13px;line-height:1.55;overflow-wrap:anywhere}',
      '.dsh-gtiit-sched-title a{color:var(--dsw-alias-label-primary);text-decoration:none}',
      '.dsh-gtiit-sched-title a:hover{text-decoration:underline}',
      '.dsh-gtiit-sched-countdown{display:inline-block;margin-top:3px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-sched-row.is-urgent .dsh-gtiit-sched-countdown{color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-sched-row.is-overdue .dsh-gtiit-sched-countdown{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-sched-ignore{flex:none;border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary);border-radius:7px;padding:2px 8px;font-size:11px;line-height:1.6;cursor:pointer}',
      '.dsh-gtiit-sched-ignore:hover{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-sched-more{width:100%;border:0;border-top:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary);padding:8px 12px;font-size:11.5px;cursor:pointer}',
      '.dsh-gtiit-sched-more:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-sched-empty{padding:28px 16px;text-align:center;border:1px dashed var(--dsw-alias-border-l1);border-radius:13px;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dsh-gtiit-learning-workspace{display:flex;flex-direction:column;min-width:0}',
      '.dsh-gtiit-subtabs{display:inline-flex;align-self:flex-start;gap:3px;margin:0 0 16px;padding:3px;max-width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-subtab{appearance:none;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);padding:6px 16px;font:inherit;font-size:12.5px;font-weight:550;line-height:1.45;cursor:pointer;white-space:nowrap}',
      '.dsh-gtiit-subtab:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-subtab.is-active{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-weight:650;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
      '.dsh-gtiit-subtab-body{min-width:0}',
      '.dsh-gtiit-learning-head{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}',
      '.dsh-gtiit-learning-title{font-size:18px;font-weight:700;letter-spacing:-.015em;line-height:1.4}',
      '.dsh-gtiit-learning-sub{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-studybar{position:sticky;top:-4px;z-index:2;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 3px 12px rgba(0,0,0,.05)}',
      '.dsh-gtiit-studybar-count{font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}',
      '.dsh-gtiit-mistake-course{padding:13px 15px;gap:9px}',
      '.dsh-gtiit-mistake-course-head,.dsh-gtiit-mistake-chapter-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.dsh-gtiit-mistake-chapter{margin-top:4px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;gap:6px}',
      '.dsh-gtiit-mistake-chapter-head .dsh-gtiit-checkline{padding:2px 0}',
      '.dsh-gtiit-mistake-item{padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);transition:border-color .14s ease,background .14s ease}',
      '.dsh-gtiit-mistake-item:hover{border-color:var(--dsw-alias-border-l2)}',
      '.dsh-gtiit-mistake-item.is-picked{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-learning-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;min-height:280px;padding:32px 24px;border:1px dashed var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-learning-empty-mark{font-size:22px;line-height:1}',
      '.dsh-gtiit-learning-empty-title{font-size:15px;font-weight:680}',
      '.dsh-gtiit-learning-empty p{margin:0;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-btn-quiet{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);font-weight:500;box-shadow:none}',
      '.dsh-gtiit-btn-quiet:hover:not(:disabled){background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-btn-black{border-color:#111;color:#111;background:transparent}',
      '.dsh-gtiit-btn-black:hover:not(:disabled){border-color:#111;color:#111;background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-attendance-card.is-ok .dsh-gtiit-attendance-big{color:var(--dsw-alias-state-success-primary)}',
      '.dsh-gtiit-attendance-card.is-warn .dsh-gtiit-attendance-big{color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-attendance-card.is-error .dsh-gtiit-attendance-big{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-attendance-card.is-ok .dsh-gtiit-dash-progress > span{background:var(--dsw-alias-state-success-primary)}',
      '.dsh-gtiit-attendance-card.is-warn .dsh-gtiit-dash-progress > span{background:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-attendance-card.is-error .dsh-gtiit-dash-progress > span{background:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-dash-row.dsh-gtiit-attendance-row{margin:6px 0;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}',
      '.dsh-gtiit-attend-rate.is-ok{color:var(--dsw-alias-state-success-primary)}',
      '.dsh-gtiit-attend-rate.is-warn{color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-attend-rate.is-error{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-range-fields{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-top:10px}',
      '.dsh-gtiit-range-fields .dsh-gtiit-field{flex:1 1 230px;min-width:0}',
    ];

    const CSS = [
      '.dsh-gtiit{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5}',
      '.dsh-gtiit-header{display:flex;align-items:center;gap:10px;padding:16px 20px 12px}',
      '.dsh-gtiit-heading{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.dsh-gtiit-title{font-size:15px;font-weight:600}',
      '.dsh-gtiit-sub{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-spacer{flex:1 1 auto}',
      '.dsh-gtiit-user{font-size:12px;color:var(--dsw-alias-label-secondary);max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-gtiit-tabs{display:flex;gap:6px;padding:0 20px 10px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-tab{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:4px 10px;border-radius:999px;cursor:pointer}',
      '.dsh-gtiit-tab:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-tab.is-active{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.dsh-gtiit-notice{margin:10px 20px 0;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);font-size:12px;color:var(--dsw-alias-label-secondary);word-break:break-word}',
      '.dsh-gtiit-body{flex:1 1 auto;min-height:0;overflow:auto;padding:16px 20px 28px}',
      '.dsh-gtiit-btn{appearance:none;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 12px;font-size:12px;cursor:pointer;white-space:nowrap;flex:0 0 auto}',
      '.dsh-gtiit-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-btn:disabled{opacity:.5;cursor:default}',
      '.dsh-gtiit-btn-sm{padding:2px 8px;font-size:11px}',
      '.dsh-gtiit-btn-primary{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.dsh-gtiit-btn-primary:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-login{display:flex;justify-content:center;padding-top:24px}',
      '.dsh-gtiit-card{width:100%;max-width:380px;display:flex;flex-direction:column;gap:12px;padding:20px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-card-title{font-size:14px;font-weight:600}',
      '.dsh-gtiit-hint{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.6}',
      '.dsh-gtiit-field{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-input{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;outline:none}',
      '.dsh-gtiit-input:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-error{font-size:12px;color:var(--dsw-alias-state-error-primary);word-break:break-word}',
      '.dsh-gtiit-toolbar{display:flex;align-items:center;gap:10px;margin-bottom:10px}',
      '.dsh-gtiit-course{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;margin-bottom:8px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
      '.dsh-gtiit-course-head{display:flex;align-items:center;gap:8px;width:100%;padding:10px 12px;background:transparent;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}',
      '.dsh-gtiit-course-head:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-gtiit-chevron{width:12px;color:var(--dsw-alias-label-secondary);transition:transform .12s ease;display:inline-block}',
      '.dsh-gtiit-chevron.is-open{transform:rotate(90deg)}',
      '.dsh-gtiit-course-name{flex:1 1 auto;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-gtiit-course-body{padding:4px 12px 12px 32px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-course-actions{display:flex;justify-content:flex-end;padding:0 0 4px}',
      '.dsh-gtiit-section{margin-top:10px}',
      '.dsh-gtiit-section-name{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);margin-bottom:6px}',
      '.dsh-gtiit-module{padding:5px 0}',
      '.dsh-gtiit-module-head{display:flex;align-items:baseline;gap:8px;min-width:0}',
      '.dsh-gtiit-tag{flex:0 0 auto;font-size:10px;line-height:1.5;padding:0 6px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.dsh-gtiit-module-name{font-size:13px;word-break:break-word;flex:1 1 auto;min-width:0}',
      '.dsh-gtiit-files{display:flex;flex-direction:column;gap:2px;margin:4px 0 6px 12px}',
      '.dsh-gtiit-file{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0;cursor:pointer}',
      '.dsh-gtiit-check{flex:0 0 auto;margin:0;accent-color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-file-name{color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-gtiit-file-size{font-size:11px;white-space:nowrap}',
      '.dsh-gtiit-empty{padding:24px 0;text-align:center;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-group{margin-bottom:14px}',
      '.dsh-gtiit-group-head{display:flex;align-items:center;gap:8px;width:100%;padding:6px 2px;background:transparent;border:0;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:600;letter-spacing:.02em;text-align:left;cursor:pointer}',
      '.dsh-gtiit-group-head:hover{color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-group-name{flex:1 1 auto}',
      '.dsh-gtiit-group-count{font-weight:400;white-space:nowrap}',
      '.dsh-gtiit-group-body{padding-top:6px}',
      '.dsh-gtiit-selbar{display:flex;align-items:center;gap:8px;padding:10px 20px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:12px}',
      '.dsh-gtiit-day{margin-bottom:14px}',
      '.dsh-gtiit-day-head{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);margin-bottom:6px}',
      '.dsh-gtiit-event{display:flex;gap:10px;padding:7px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-gtiit-event:last-child{border-bottom:0}',
      '.dsh-gtiit-event-time{flex:0 0 auto;width:42px;font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
      '.dsh-gtiit-event-body{flex:1 1 auto;min-width:0}',
      '.dsh-gtiit-event-name{font-size:13px;word-break:break-word}',
      '.dsh-gtiit-event-meta{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-gtiit-addevent{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;padding:10px;border:1px dashed var(--dsw-alias-border-l1);border-radius:10px}',
      '.dsh-gtiit-addevent .dsh-gtiit-input{flex:1 1 130px;min-width:0}',
      '.dsh-gtiit-event-del{flex:0 0 auto;border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:15px;line-height:1;padding:2px 4px}',
      '.dsh-gtiit-event-del:hover{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-event-ignore{flex:0 0 auto;border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary);border-radius:5px;padding:0 6px;font-size:10px;line-height:1.7;cursor:pointer;white-space:nowrap}',
      '.dsh-gtiit-event-ignore:hover{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-cats{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 8px}',
      '.dsh-gtiit-chip{appearance:none;border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary);border-radius:999px;padding:1px 9px;font-size:11px;cursor:pointer;white-space:nowrap}',
      '.dsh-gtiit-chip:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-chip.is-active{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-cat{flex:0 0 auto;font-size:10px;line-height:1.5;padding:0 5px;border-radius:4px;border:1px solid currentColor;white-space:nowrap;opacity:.8}',
      '.dsh-gtiit-cat.tone-lesson{color:var(--dsw-alias-brand-primary)}',
      '.dsh-gtiit-cat.tone-homework{color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-cat.tone-lab{color:var(--dsw-alias-state-success-primary)}',
      '.dsh-gtiit-cat.tone-exam{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-cat.tone-muted{color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-dlbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 20px 0;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-dlbar-path{flex:1 1 160px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-gtiit-setting{display:flex;flex-direction:column;gap:10px;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);margin-bottom:12px}',
      '.dsh-gtiit-setting-label{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-setting-path{font-size:12px;word-break:break-all;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;padding:6px 8px;color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-setting-actions{display:flex;gap:8px;flex-wrap:wrap}',
      '.dsh-gtiit-setting-manual{display:flex;gap:8px;align-items:center}',
      '.dsh-gtiit-setting-manual .dsh-gtiit-input{flex:1 1 auto;min-width:0}',
      '.dsh-gtiit-dash{display:flex;flex-direction:column;gap:14px;padding:0 20px 28px}',
      '.dsh-gtiit-dash-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.dsh-gtiit-dash-title{font-size:20px;line-height:1.35;font-weight:700}',
      '.dsh-gtiit-dash-sub{font-size:12px;color:var(--dsw-alias-label-secondary);margin-top:3px}',
      '.dsh-gtiit-dash-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.dsh-gtiit-dash-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}',
      '.dsh-gtiit-dash-metric{display:flex;flex-direction:column;gap:4px;min-width:0;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-dash-metric-label{font-size:11px;letter-spacing:.04em;color:var(--dsw-alias-label-secondary);text-transform:uppercase}',
      '.dsh-gtiit-dash-metric-value{font-size:25px;line-height:1.2;font-weight:720;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}',
      '.dsh-gtiit-dash-metric-hint{font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-dash-grid-2{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:12px;align-items:start}',
      '.dsh-gtiit-dash-card{min-width:0;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-dash-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px}',
      '.dsh-gtiit-dash-card-title{font-size:14px;font-weight:680}',
      '.dsh-gtiit-dash-card-note{font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-dash-progress{height:9px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;margin:8px 0 11px}',
      '.dsh-gtiit-dash-progress > span{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);min-width:0}',
      '.dsh-gtiit-dash-kpis{display:flex;align-items:baseline;gap:16px;flex-wrap:wrap}',
      '.dsh-gtiit-dash-big{font-size:30px;font-weight:750;font-variant-numeric:tabular-nums}',
      '.dsh-gtiit-dash-stat{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-dash-stat b{color:var(--dsw-alias-label-primary);font-weight:620;font-variant-numeric:tabular-nums}',
      '.dsh-gtiit-dash-details{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary);margin-top:8px}',
      '.dsh-gtiit-dash-details summary{cursor:pointer;color:var(--dsw-alias-label-primary);width:max-content;max-width:100%}',
      '.dsh-gtiit-dash-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:12px}',
      '.dsh-gtiit-dash-row:last-child{border-bottom:0}',
      '.dsh-gtiit-dash-row-main{min-width:0;flex:1 1 auto}',
      '.dsh-gtiit-dash-row-name{font-size:13px;line-height:1.45;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dsh-gtiit-dash-row-meta{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);margin-top:2px}',
      '.dsh-gtiit-dash-row-side{flex:0 0 auto;font-size:12px;color:var(--dsw-alias-label-secondary);text-align:right;font-variant-numeric:tabular-nums}',
      '.dsh-gtiit-dash-row-side b{display:block;color:var(--dsw-alias-label-primary);font-weight:650}',
      '.dsh-gtiit-dash-empty{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);padding:6px 0}',
      '.dsh-gtiit-dash-connect{display:flex;flex-direction:column;gap:10px;padding:18px 20px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-dash-connect-title{font-size:16px;font-weight:680}',
      '.dsh-gtiit-dash-connect p{margin:0;font-size:12px;line-height:1.75;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-dash-offline{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-gtiit-dash-offline-title{font-size:13px;line-height:1.55;font-weight:660;color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gtiit-dash-code{display:inline-block;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:28px;line-height:1.4;letter-spacing:.12em;font-weight:700;padding:4px 12px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);width:max-content;max-width:100%}',
      '.dsh-gtiit-dash-tags{display:flex;flex-wrap:wrap;gap:6px}',
      '.dsh-gtiit-dash-tag{display:inline-flex;align-items:center;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;padding:1px 8px;font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gtiit-dash-tag.is-good{color:var(--dsw-alias-state-success-primary);border-color:currentColor}',
      '.dsh-gtiit-dash-linkbtn{border:0;background:transparent;padding:0;color:inherit;font:inherit;font-weight:inherit;text-align:inherit;cursor:pointer}',
      '.dsh-gtiit-dash-linkbtn:hover{text-decoration:underline}',
      '.dsh-gtiit-dash-error{font-size:12px;line-height:1.55;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gtiit-dash-footer{font-size:11px;line-height:1.7;color:var(--dsw-alias-label-secondary)}',
      '@media(max-width:760px){.dsh-gtiit-dash-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dsh-gtiit-dash-grid-2{grid-template-columns:1fr}}',
      '@media(max-width:430px){.dsh-gtiit-dash{padding:0 14px 22px}.dsh-gtiit-dash-grid{grid-template-columns:1fr}}',
    ].concat(STYLE_OVERRIDES).join('\n');

    async function callApi(path, body) {
      const init = body === undefined
        ? { method: 'GET' }
        : {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-dsh-gtiit-client': '1' },
            body: JSON.stringify(body),
          };
      const response = await fetch('/gtiit/api' + path, init);
      let data = null;
      try {
        data = await response.json();
      } catch (error) {
        data = null;
      }
      if (!response.ok) {
        const failure = new Error((data && data.error) || 'HTTP ' + response.status);
        failure.status = response.status;
        throw failure;
      }
      return data || {};
    }

    function LecturePdfButton({ text, openFile }) {
      const [busy, setBusy] = React.useState(false);
      const [result, setResult] = React.useState(null);
      const [error, setError] = React.useState('');
      const save = async () => {
        if (busy || !text.trim()) return;
        setBusy(true);
        setResult(null);
        setError('');
        try {
          const pdf = await callApi('/lecture/export-pdf', { text });
          setResult({ source: text, path: pdf.path });
        } catch (failure) {
          setError(failure.message || '讲义 PDF 未保存，请重试。');
        } finally { setBusy(false); }
      };
      const style = { border: '1px solid var(--dsw-alias-border-l1, currentColor)', borderRadius: 8,
        color: 'inherit', background: 'transparent', padding: '5px 12px', cursor: 'pointer', font: 'inherit' };
      return h('div', { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, margin: '10px 0', fontSize: 13 } },
        h('button', { type: 'button', style, disabled: busy || !text.trim(), onClick: save },
          busy ? '正在导出…' : '导出讲义 PDF'),
        result && result.source === text ? h('span', { role: 'status', title: result.path, style: { overflowWrap: 'anywhere' } },
          typeof openFile === 'function'
            ? h('button', { type: 'button', style, onClick: () => openFile(result.path) }, '打开 PDF')
            : '已保存：' + result.path) : null,
        error ? h('span', { role: 'alert' }, ' ' + error) : null);
    }

    // DSH ui-chat declares useChat in SessionStandardProps. The slot renderer
    // supplies it separately from TurnTailOwnerProps (turn, seq, openFile).
    // Mount a separate hook consumer only when the host provides that binding.
    function LectureTurnExport(props) {
      const { turn, seq } = props;
      const tail = turn?.data?.get?.('turn-tail');
      if (typeof props.useChat !== 'function' || turn?.status !== 'closed' ||
          turn.end?.data?.reason?.kind !== 'completed' || tail?.branchUnavailable !== false ||
          tail.turn !== turn.turn || tail.seq !== turn.end.seq) return null;
      const answer = tail.closing;
      if (!answer?.finalNode?.messageId || answer.finalNode.seq !== seq || !Array.isArray(answer.blocks)) return null;
      return h(LectureReply, { ...props, answer, key: answer.finalNode.messageId });
    }

    function LectureReply({ turn, seq, openFile, useChat, answer }) {
      const lecture = useChat(snapshot => {
        const keys = snapshot?.locations?.getTurn?.(turn.turn);
        if (!keys || !snapshot.nodes?.get) return false;
        let found = false;
        for (const key of keys) {
          const node = snapshot.nodes.get(key);
          if (!node) return false;
          if (node.kind === 'turn-tail' || node.kind === 'turn-process') continue;
          if (node.anchorSeq > seq || node.kind === 'steering') return false;
          if (node.kind !== 'user') continue;
          const source = node.data?.source;
          // Reject mixed/queued prompts. Never classify a turn by user text.
          if (found || source?.kind !== 'user' || typeof source.rpcId !== 'string' ||
              !/^gtiit-lecture:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(source.rpcId)) return false;
          found = true;
        }
        return found;
      });
      if (!lecture) return null;
      const text = answer.blocks.filter(b => b.kind === 'text' && typeof b.text === 'string').map(b => b.text).join('');
      return text.trim() ? h(LecturePdfButton, { text, openFile }) : null;
    }

    function ManualLectureExport() {
      const [text, setText] = React.useState('');
      return h('details', null,
        h('summary', null, '从已有讲义正文导出 PDF'),
        h('label', null, '粘贴要导出的讲义正文（仅在本机处理）',
          h('textarea', { value: text, rows: 6, style: { width: '100%' }, onChange: e => setText(e.target.value) })),
        h(LecturePdfButton, { text }));
    }

    function formatSize(bytes) {
      const value = Number(bytes);
      if (!Number.isFinite(value) || value <= 0) return '';
      const units = ['B', 'KB', 'MB', 'GB'];
      let size = value;
      let index = 0;
      while (size >= 1024 && index < units.length - 1) {
        size /= 1024;
        index += 1;
      }
      const text = size >= 10 || index === 0 ? String(Math.round(size)) : size.toFixed(1);
      return text + ' ' + units[index];
    }

    function pad2(value) {
      return value < 10 ? '0' + value : String(value);
    }

    const CHINA_OFFSET_SECONDS = 8 * 60 * 60;
    const CHINA_OFFSET_MS = CHINA_OFFSET_SECONDS * 1000;
    const EVENT_WINDOW_SECONDS = 60 * 24 * 60 * 60;
    const EVENT_HISTORY_SECONDS = 14 * 24 * 60 * 60;

    // The host derives terms from Moodle course metadata and sends the label
    // and sort order along with each course; the browser only groups the DTO.
    function buildGroups(courses) {
      const buckets = new Map();
      for (const course of courses) {
        const key = String(course.termKey || 'unknown');
        let bucket = buckets.get(key);
        if (bucket === undefined) {
          const sort = Number(course.termSort);
          bucket = {
            key: key,
            sort: Number.isFinite(sort) ? sort : -1,
            label: String(course.termLabel || '未识别学期'),
            courses: [],
          };
          buckets.set(key, bucket);
        }
        bucket.courses.push(course);
      }
      return Array.from(buckets.values()).sort((left, right) => {
        if (left.sort !== right.sort) return right.sort - left.sort;
        if (left.key === 'unknown') return 1;
        if (right.key === 'unknown') return -1;
        return left.label.localeCompare(right.label, 'zh');
      });
    }

    const MODULE_LABELS = {
      resource: '文件',
      folder: '文件夹',
      url: '链接',
      forum: '论坛',
      assign: '作业',
      quiz: '测验',
      page: '页面',
      label: '说明',
      book: '手册',
      lesson: '课程',
      choice: '投票',
      feedback: '反馈',
      workshop: '工作坊',
      wiki: '词条',
      glossary: '词条',
      scorm: '课件包',
      imscp: '课件包',
      chat: '聊天',
      attendance: '签到',
    };

    function decodeEntities(value) {
      return String(value || '')
        .replace(/&#x([0-9a-f]+);/gi, (whole, hex) => {
          const code = parseInt(hex, 16);
          return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
        })
        .replace(/&#(\d+);/g, (whole, digits) => {
          const code = parseInt(digits, 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
        })
        .replace(/&nbsp;/gi, ' ')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&amp;/gi, '&');
    }

    // Moodle names arrive as HTML fragments or entity-escaped text; strip the
    // tags first so an entity that decodes to '<' is not then read as markup.
    function cleanText(value) {
      return decodeEntities(String(value || '').replace(/<[^>]*>/g, ' '))
        .replace(/[\u0000-\u001f\u007f\ufffd\u200b-\u200d\u2060\ufeff\u00ad]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    // Course names are not unique across terms/sections. Schedule filters use
    // the real Moodle course id when available and keep the name only as a
    // fallback for manual or legacy records.
    function scheduleCourseKey(item) {
      const id = Number(item && item.courseId);
      if (Number.isSafeInteger(id) && id > 0) return 'c:' + id;
      const name = cleanText(item && item.course || '');
      return name ? 'n:' + name : '';
    }

    // The host classifies files once (name plus MIME type) and is the
    // authority when downloading. These entries only describe the DTO's
    // category key for labels and filters.
    const FILE_CATEGORIES = [
      { key: 'exam', label: '考试', tone: 'exam' },
      { key: 'lab', label: '实验', tone: 'lab' },
      { key: 'homework', label: '作业', tone: 'homework' },
      { key: 'lecture', label: '课件', tone: 'lesson' },
      { key: 'material', label: '资料', tone: 'muted' },
      { key: 'other', label: '其他', tone: 'muted' },
    ];
    const CATEGORY_BY_KEY = Object.fromEntries(FILE_CATEGORIES.map((category) => [category.key, category]));
    const FILE_CATEGORIES_BY_KEY = CATEGORY_BY_KEY;
    const FORMAT_LABELS = {
      pdf: 'PDF', presentation: 'PPT 演示', document: 'Word / 文档', spreadsheet: 'Excel / 表格',
      audio: '音频', video: '视频', image: '图片', archive: '压缩包', other: '其他格式',
    };
    const FORMAT_FILTERS = ['all', 'pdf', 'presentation', 'document', 'spreadsheet', 'audio', 'video', 'image', 'archive', 'other'];
    const FORMAT_BY_EXTENSION = {
      pdf: 'pdf',
      ppt: 'presentation', pptx: 'presentation', pps: 'presentation', ppsx: 'presentation', odp: 'presentation', key: 'presentation',
      doc: 'document', docx: 'document', odt: 'document', rtf: 'document', txt: 'document', md: 'document',
      xls: 'spreadsheet', xlsx: 'spreadsheet', xlsm: 'spreadsheet', ods: 'spreadsheet', csv: 'spreadsheet',
      mp3: 'audio', wav: 'audio', m4a: 'audio', aac: 'audio', flac: 'audio', ogg: 'audio', wma: 'audio', opus: 'audio',
      mp4: 'video', m4v: 'video', mov: 'video', avi: 'video', mkv: 'video', webm: 'video', wmv: 'video',
      png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', bmp: 'image', webp: 'image', svg: 'image', heic: 'image', tif: 'image', tiff: 'image',
      zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive', bz2: 'archive', xz: 'archive',
    };

    function formatFor(file) {
      const name = cleanText(file && file.name).toLowerCase();
      const dot = name.lastIndexOf('.');
      const ext = dot >= 0 ? name.slice(dot + 1) : '';
      const mapped = FORMAT_BY_EXTENSION[ext];
      if (mapped) return mapped;
      const type = String((file && file.mimetype) || '').toLowerCase().split(';')[0].trim();
      if (type === 'application/pdf') return 'pdf';
      if (type.startsWith('audio/')) return 'audio';
      if (type.startsWith('video/')) return 'video';
      if (type.startsWith('image/')) return 'image';
      if (type.includes('presentation') || type.includes('powerpoint')) return 'presentation';
      if (type.includes('spreadsheet') || type.includes('excel')) return 'spreadsheet';
      if (type.includes('wordprocessing') || type.includes('msword')) return 'document';
      if (type.includes('zip') || type.includes('compressed') || type.includes('archive')) return 'archive';
      return 'other';
    }

    function formatLabel(key) {
      return FORMAT_LABELS[key] || FORMAT_LABELS.other;
    }

    function categoryFor(file) {
      return CATEGORY_BY_KEY[file && file.category] || CATEGORY_BY_KEY.other;
    }

    function selectionKey(item) {
      return String(item.courseId) + '|' + String(item.url);
    }

    function makeItem(course, file) {
      return {
        courseId: course.id,
        url: file.url,
        name: cleanText(file.name) || '未命名文件',
        category: categoryFor(file).key,
        mimetype: typeof file.mimetype === 'string' ? file.mimetype : '',
      };
    }

    function itemsFromDetail(course, detail) {
      if (!detail || !Array.isArray(detail.files)) return [];
      const items = [];
      for (const file of detail.files) {
        if (!file || typeof file.url !== 'string' || file.url === '') continue;
        items.push(makeItem(course, file));
      }
      return items;
    }

    const EVENT_KINDS = { deadline: '截止', assignment: '作业', quiz: '测验', exam: '考试', calendar: '日历', announcement: '公告', manual: '手动' };
    const REMINDER_KINDS = new Set(['deadline', 'assignment', 'quiz', 'exam']);
    const PREFERENCES_DEFAULT = {
      folderLayout: 'term-course-category',
      skipDownloaded: false,
      overwriteExisting: true,
      defaultCategory: 'all',
      formatFilter: 'all',
      autoSync: true,
      syncIntervalMinutes: 1440,
      reminderLeadHours: 72,
      studyLanguage: 'english',
      lectureLanguage: 'bilingual',
      mistakeLanguage: 'english',
      semesterScope: 'current',
      uploaderFilters: {},
    };
    const LANGUAGE_OPTIONS = [
      { value: 'english', label: 'English' },
      { value: 'chinese', label: '中文' },
      { value: 'bilingual', label: '中英双语' },
    ];
    const SYNC_INTERVAL_OPTIONS = [
      { value: 60, label: '每小时' },
      { value: 180, label: '每 3 小时' },
      { value: 360, label: '每 6 小时' },
      { value: 720, label: '每 12 小时' },
      { value: 1440, label: '每天一次（默认）' },
      { value: 4320, label: '每 3 天' },
      { value: 10080, label: '每周一次' },
    ];
    const FOLDER_LAYOUT_OPTIONS = [
      { value: 'term-course-category', label: '学期 / 课程 / 类型' },
      { value: 'term-category-course', label: '学期 / 类型 / 课程' },
      { value: 'term-course', label: '学期 / 课程（不分类型）' },
    ];
    const SEMESTER_SCOPE_OPTIONS = [
      { value: 'current', label: '仅当前学期（默认）' },
      { value: 'last2', label: '最近 2 个学期（含当前）' },
      { value: 'last4', label: '最近 4 个学期（含当前）' },
      { value: 'all', label: '全部已识别学期' },
    ];
    function semesterScopeValue(value) {
      return SEMESTER_SCOPE_OPTIONS.some((option) => option.value === value) ? value : 'current';
    }
    const SUBMISSION_LABELS = {
      submitted: '已提交', graded: '已评分', draft: '草稿', missing: '未提交', new: '尚未提交', unknown: '状态未知',
    };
    const MAX_TEACHER_ALIASES = 16;
    const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    function dayKey(seconds) {
      const date = new Date(seconds * 1000 + CHINA_OFFSET_MS);
      return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate());
    }

    function formatTime(seconds) {
      const date = new Date(seconds * 1000 + CHINA_OFFSET_MS);
      return pad2(date.getUTCHours()) + ':' + pad2(date.getUTCMinutes());
    }

    function formatClock(ms) {
      const date = new Date(ms + CHINA_OFFSET_MS);
      return pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate()) + ' ' + pad2(date.getUTCHours()) + ':' + pad2(date.getUTCMinutes());
    }

    function formatFullDateTime(seconds) {
      const date = new Date(seconds * 1000 + CHINA_OFFSET_MS);
      return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate()) + ' ' + pad2(date.getUTCHours()) + ':' + pad2(date.getUTCMinutes());
    }

    function formatPortalNumber(value, digits = 2) {
      if (value === null || value === undefined || value === '') return '—';
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      return number.toFixed(digits);
    }

    function formatPortalPercent(value, digits = 1) {
      if (value === null || value === undefined || value === '') return '—';
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      return formatPortalNumber(number, digits) + '%';
    }

    function portalCourseKey(value) {
      const text = String(value || '').trim().toUpperCase();
      return /^\d+$/.test(text) ? String(Number(text)) : text;
    }

    function portalCourseCodeOf(course) {
      const candidates = [course && course.fullname, course && course.shortname];
      for (const candidate of candidates) {
        const match = /^\s*(\d{5,})\b/.exec(String(candidate || ''));
        if (match) return match[1];
      }
      return '';
    }

    function portalCourseNameKey(value) {
      const ignored = new Set(['winter', 'spring', 'summer', 'fall', 'autumn']);
      const tokens = Array.from(new Set((String(value || '').toLowerCase().match(/[a-z]{2,}/g) || [])
        .filter((token) => !ignored.has(token))));
      // Only use a distinctive, order-independent title signature as a
      // fallback. One-word titles (for example Physics 1/Physics 2 after
      // dropping numerals) are too ambiguous to match.
      return tokens.length >= 2 ? tokens.sort().join(' ') : '';
    }

    function portalGreeting() {
      const hour = new Date(Date.now() + CHINA_OFFSET_MS).getUTCHours();
      if (hour < 6) return '夜深了';
      if (hour < 12) return '上午好';
      if (hour < 18) return '下午好';
      return '晚上好';
    }

    function formatDeadlineCountdown(eventSeconds) {
      const seconds = Number(eventSeconds) - Math.floor(Date.now() / 1000);
      if (!Number.isFinite(seconds)) return '';
      if (seconds < 0) return '已过截止时间';
      if (seconds < 3600) return Math.max(1, Math.round(seconds / 60)) + ' 分钟后';
      if (seconds < 86400) return Math.ceil(seconds / 3600) + ' 小时后';
      return Math.ceil(seconds / 86400) + ' 天后';
    }

    function formatPortalRate(value) {
      if (value === null || value === undefined || value === '') return '—';
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      return number > 0 && number <= 1
        ? formatPortalNumber(number * 100, 1) + '%'
        : formatPortalNumber(number, 1) + '%';
    }

    // Prefer the host's stable, URL-safe selection key. Older cached analysis
    // payloads do not have studyKey yet; those use this legacy tuple and the
    // host accepts it too, so upgrading does not silently block selection.
    function mistakeStudyKey(item) {
      if (item && typeof item.studyKey === 'string' && item.studyKey) return item.studyKey;
      return [
        item && item.courseId !== undefined ? item.courseId : '',
        item && item.module ? item.module : '',
        item && item.moduleInstance !== undefined ? item.moduleInstance : 0,
        item && item.name ? item.name : '',
      ].join('|');
    }

    function attendanceTone(rate) {
      if (rate === null || rate === undefined || rate === '') return 'unknown';
      const value = Number(rate);
      if (!Number.isFinite(value)) return 'unknown';
      if (value <= 80) return 'error';
      if (value < 85) return 'warn';
      return 'ok';
    }

    function overallAttendanceTone(summary, courses) {
      // The semester status follows the weakest known course:
      // any red course => red, otherwise any yellow course => yellow,
      // otherwise all known courses are >=85% => green.
      // Only fall back to the aggregate rate when no course rate is available.
      const tones = (Array.isArray(courses) ? courses : [])
        .map((item) => attendanceTone(item && item.rate))
        .filter((tone) => tone !== 'unknown');
      const own = attendanceTone(summary && summary.rate);
      if (tones.includes('error')) return 'error';
      if (tones.includes('warn')) return 'warn';
      if (tones.length > 0) return 'ok';
      return own;
    }

    function formatScore(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      return (Math.round(number * 10) / 10).toString();
    }

    function icsStamp(seconds) {
      const date = new Date(seconds * 1000);
      return date.getUTCFullYear() + pad2(date.getUTCMonth() + 1) + pad2(date.getUTCDate()) + 'T' +
        pad2(date.getUTCHours()) + pad2(date.getUTCMinutes()) + pad2(date.getUTCSeconds()) + 'Z';
    }

    function icsEscape(value) {
      return String(value || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, (match) => '\\' + match);
    }

    function buildReminderIcs(list, nowSeconds) {
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//GTIIT Moodle DSH//Study Reminders//ZH-CN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:GTIIT DDL 提醒',
      ];
      for (const event of list) {
        const kind = REMINDER_KINDS.has(event.kind) ? event.kind : 'calendar';
        const end = Number(event.endAt) > Number(event.timesort) ? Number(event.endAt) : Number(event.timesort) + 3600;
        const name = String(event.name || '事件');
        const prefix = (EVENT_KINDS[kind] || '截止') + ' · ';
        lines.push('BEGIN:VEVENT');
        lines.push('UID:' + icsEscape(String(event.id || ('gtiit-' + event.timesort))).slice(0, 180) + '@gtiit-dsh.local');
        lines.push('DTSTAMP:' + icsStamp(nowSeconds));
        lines.push('DTSTART:' + icsStamp(Number(event.timesort)));
        lines.push('DTEND:' + icsStamp(end));
        lines.push('SUMMARY:' + icsEscape(name.startsWith(prefix) ? name : prefix + name));
        if (event.course) lines.push('DESCRIPTION:' + icsEscape(event.course + (event.action ? ' · ' + event.action : '')));
        if (event.venue) lines.push('LOCATION:' + icsEscape(event.venue));
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('TRIGGER:PT0S');
        lines.push('DESCRIPTION:' + icsEscape('GTIIT DDL 提醒'));
        lines.push('END:VALARM');
        lines.push('END:VEVENT');
      }
      lines.push('END:VCALENDAR');
      return lines.join('\r\n') + '\r\n';
    }

    function csvCell(value) {
      const text = value === null || value === undefined ? '' : String(value);
      return '"' + text.replace(/"/g, '""') + '"';
    }

    function buildAnalyticsReportCsv(data) {
      const report = data || {};
      const rows = [[
        '记录类型', '课程', '项目', '得分率(%)', '原始成绩', '提交/评分状态',
        '教师反馈', '截止时间', 'Moodle 链接',
      ]];
      const summary = report.summary || {};
      rows.push([
        '总览', '全部有数据的课程', '已公布成绩项的平均得分率',
        summary.average === null || summary.average === undefined ? '' : summary.average,
        '', '', cleanText(report.dataNote || ''), '', '',
      ]);
      for (const course of (Array.isArray(report.courses) ? report.courses : [])) {
        rows.push([
          '课程概览', cleanText(course.name || ''),
          '已公布 ' + (Number(course.gradedCount) || 0) + ' 项；待公布 ' + (Number(course.pendingCount) || 0) + ' 项；缺失/待续交 ' + (Number(course.missingCount) || 0) + ' 项',
          course.average === null || course.average === undefined ? '' : course.average,
          '', '', '', '', course.url || '',
        ]);
        for (const item of (Array.isArray(course.items) ? course.items : [])) {
          rows.push([
            '成绩项', cleanText(course.name || ''), cleanText(item.name || ''),
            item.percentage === null || item.percentage === undefined ? '' : item.percentage,
            cleanText(item.formatted || item.raw || ''),
            item.hidden ? '成绩未向学生显示' : (item.percentage === null || item.percentage === undefined ? '未公布' : '已公布'),
            cleanText(item.feedback || ''), '', item.url || '',
          ]);
        }
        for (const assignment of (Array.isArray(course.assignments) ? course.assignments : [])) {
          rows.push([
            '作业/测验', cleanText(course.name || ''), cleanText(assignment.name || ''),
            '', cleanText(assignment.grade === null || assignment.grade === undefined ? '' : assignment.grade),
            cleanText(assignment.state || ''),
            cleanText(assignment.feedback || ''),
            Number(assignment.dueDate) > 0 ? formatFullDateTime(assignment.dueDate) : '',
            assignment.url || '',
          ]);
        }
      }
      return '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
    }

    function saveTextFile(fileName, text, type) {
      const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function formatDayLabel(key) {
      const parts = key.split('-').map(Number);
      const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      const text = parts[1] + '月' + parts[2] + '日 ' + WEEKDAYS[date.getUTCDay()];
      const nowSeconds = Math.floor(Date.now() / 1000);
      const todayKey = dayKey(nowSeconds);
      if (key === todayKey) return '今天 · ' + text;
      const tomorrowKey = dayKey(nowSeconds + 86400);
      if (key === tomorrowKey) return '明天 · ' + text;
      return text;
    }

    // datetime-local has no timezone. The panel treats its wall clock as
    // China Standard Time (UTC+8, no DST), matching the schedule display.
    function chinaInputToSeconds(value) {
      const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(value || ''));
      if (!match) return NaN;
      const parts = match.slice(1).map((part) => Number(part || 0));
      return Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5]) / 1000 - CHINA_OFFSET_SECONDS;
    }

    function chinaInputFromEpochMs(epochMs) {
      const numeric = Number(epochMs);
      if (!Number.isFinite(numeric)) return '';
      return new Date(numeric + CHINA_OFFSET_MS).toISOString().slice(0, 16);
    }

    function defaultMailHistoryRange() {
      const end = Date.now();
      return { start: chinaInputFromEpochMs(end - 48 * 3600 * 1000), end: chinaInputFromEpochMs(end) };
    }

    function SchoolIcon(props) {
      const size = (props && props.size) || 18;
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block', color: 'currentColor' },
      },
        h('path', { d: 'M12 4 2.5 8.5 12 13l9.5-4.5L12 4Z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M6.5 10.8V15c0 1.4 2.5 2.6 5.5 2.6s5.5-1.2 5.5-2.6v-4.2', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M20.5 9.4v4.4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      );
    }

    let getDshSessionId = null;
    let openDshConversation = null;
    let openNewDshConversation = null;


    // The split pane owns one desktop browser guest per recognition task.
    // Keep only projected, user-visible assignments in the plugin instance.
    let openDshPortalBrowser = null;
    function webworkDue(text, now) {
      const input = text.replace(/\s+/g, ' ').trim();
      if (/past due|has passed|answers? available|closed|not (?:yet )?open|已截止|未开放/i.test(input)) return 0;
      const match = input.match(/(?:\bdue\b(?: date)?|\bcloses?\b|\bdeadline\b|截止(?:时间|日期)?)[ :：]*(.{1,100})/i);
      if (!match) return 0;
      const value = match[1].replace(/(\d)T(?=\d\d:)/, '$1 ').replace(/\b(?:at|on)\b/gi, ' ').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
      const time = value.match(/\b(\d{1,2}):(\d\d)(?::(\d\d))?\s*(am|pm)?/i);
      if (!time) return 0;
      let hour = Number(time[1]);
      const minute = Number(time[2]), second = Number(time[3] || 0);
      if (hour > 23 || minute > 59 || second > 59) return 0;
      if (time[4]) {
        if (hour < 1 || hour > 12) return 0;
        hour = hour % 12 + (time[4].toLowerCase() === 'pm' ? 12 : 0);
      }
      const date = value.replace(time[0], ' ').replace(/\s+/g, ' ');
      let y, m, d;
      const iso = date.match(/\b(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})\b/);
      const us = date.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d|\d\d)\b/);
      const en = date.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?(?: (20\d\d))?\b/i);
      if (iso) [, y, m, d] = iso.map(Number);
      else if (us) {
        m = +us[1]; d = +us[2]; y = +us[3] + (us[3].length === 2 ? 2000 : 0);
        if (m > 12) [m, d] = [d, m];
      } else if (en) {
        m = 1 + 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(en[1].toLowerCase());
        d = +en[2]; y = Number(en[3] || 0);
      } else return 0;
      // GTIIT uses China time for unlabeled local dates. Respect explicit offsets.
      const offset = value.match(/(?:UTC|GMT|\s|:\d\d)([+-])(\d{1,2})(?::?(\d\d))?\b/i);
      const zone = date.match(/\b([A-Z]{2,5})\b/g) || [];
      if (zone.some(z => /^(?:[EPMA][DS]T|CEST|CET|IST|BST|HKT)$/.test(z))) return 0;
      let minutes = /\b(?:UTC|GMT|Z)\b/i.test(date) || /Z$/i.test(value) ? 0 : 480;
      if (offset) {
        if (+offset[2] > 14 || +offset[3] > 59) return 0;
        minutes = (offset[1] === '-' ? -1 : 1) * (60 * +offset[2] + Number(offset[3] || 0));
      }
      const localYear = new Date(now * 1000 + minutes * 60000).getUTCFullYear();
      for (const year of y ? [y] : [localYear, localYear + 1]) {
        const t = Date.UTC(year, m - 1, d, hour, minute, second);
        if (new Date(t).getUTCMonth() !== m - 1 || new Date(t).getUTCDate() !== d) continue;
        const due = t / 1000 - minutes * 60;
        if (due > now && due - now <= (y ? 366 : 150) * 86400) return due;
      }
      return 0;
    }

    // Runs only in the selected webview. Never return links, HTML, or form data.
    function readWebworkPage(parseDue) {
      if (location.protocol !== 'https:' || !/\.(?:gtiit\.edu\.cn|technion\.ac\.il)$/i.test(location.hostname)) return null;
      if (!/webwork/i.test(location.hostname) && !/\/webwork2?(?:\/|$)/i.test(location.pathname)) {
        return location.hostname === 'moodle.gtiit.edu.cn' && document.querySelector('iframe#contentframe,iframe#tool_content,iframe.ltiLaunchFrame')
          ? { blocked: true } : null;
      }
      const now = Math.floor(Date.now() / 1000);
      const items = [];
      const visible = el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
      const text = el => visible(el) ? el.innerText.replace(/\s+/g, ' ').trim() : '';
      let unmatched = 0;
      for (const row of document.querySelectorAll('li[data-set-status], table tr')) {
        if (!visible(row) || items.length >= 150) continue;
        let name, status;
        if (row.matches('li')) {
          if (!['open', 'reduced'].includes(row.dataset.setStatus)) continue;
          name = text(row.querySelector('a.fw-bold, [dir="ltr"] a'));
          status = text(row.querySelector('.font-sm'));
        } else {
          const cells = Array.from(row.cells);
          const heads = Array.from(row.closest('table').querySelectorAll('thead tr:first-child th'), text);
          const titleIndex = heads.findIndex(t => /^(?:assignment|set|homework|problem set|作业)/i.test(t));
          const dueIndex = heads.findIndex(t => /^(?:due|closes?|deadline|截止)/i.test(t));
          const link = Array.from(row.querySelectorAll('td a:not(.hardcopy-link)')).find(a => text(a));
          name = titleIndex >= 0 && text(cells[titleIndex]) || text(link);
          if (!name || !row.querySelector('td')) continue;
          status = dueIndex >= 0 ? 'Due ' + text(cells[dueIndex]) :
            cells.map(text).find(t => t !== name && /(?:\bdue\b|\bcloses?\b|deadline|截止)/i.test(t)) || '';
        }
        if (!name || name.length > 160 || /https?:|[?&=]|token|password|sesskey/i.test(name) || !status) continue;
        const timesort = parseDue(status, now);
        if (!timesort) { if (!/passed|closed|past due|已截止/i.test(status)) unmatched++; continue; }
        items.push({ name, timesort, completed: /\bcompleted\b|已完成/i.test(status) && !/not completed/i.test(status) });
      }
      const course = location.pathname.match(/\/webwork2\/GTIIT_(\d{8})_/i);
      const ready = !!document.querySelector('#set-list-container li[data-set-status], li[data-set-status="past-due"]');
      return { items, unmatched, ready, courseCode: course?.[1] || '' };
    }

    function mergeWebworkRows(list, entries, snapshots, ignored) {
      const result = list.slice();
      const key = s => String(s).normalize('NFKC').toLowerCase().replace(/^webwork\s*[:·-]?\s*|\s+(?:is )?due\.?$/g, '').replace(/[\s_]+/g, ' ').trim();
      for (const entry of entries) {
        const snapshot = snapshots.get(entry.url);
        if (!snapshot) continue;
        for (const row of snapshot) {
          if (row.completed || !key(row.name)) continue;
          const id = 'ww:' + entry.courseId + ':' + entry.cmid + ':' + key(row.name);
          const matches = item => item.id === id || (Number(item.courseId) === Number(entry.courseId) &&
            item.kind === 'assignment' && Math.abs(item.timesort - row.timesort) < 60 && key(item.name) === key(row.name));
          if (ignored.some(matches) || result.some(matches)) continue;
          result.push({ id, name: 'WeBWorK · ' + row.name, timesort: row.timesort, kind: 'assignment',
            courseId: entry.courseId, course: entry.course, url: entry.url, action: 'WeBWorK' });
        }
      }
      return result.sort((a, b) => a.timesort - b.timesort);
    }

    const ww = { owner: 0, snapshots: new Map(), updated: new Map(), task: null, listeners: new Set() };
    function notifyWebwork() {
      for (const listener of ww.listeners) listener();
    }
    function cancelWebwork() {
      if (ww.task) clearTimeout(ww.task.timer);
      ww.task = null;
      notifyWebwork();
    }
    function resetWebwork(owner) {
      ww.owner = owner;
      ww.snapshots.clear();
      ww.updated.clear();
      cancelWebwork();
    }

    async function openWebwork(entry, owner) {
      if (!owner || owner !== ww.owner || !/^https:\/\/moodle\.gtiit\.edu\.cn\/moodle\/mod\/(?:url|lti|webwork)\/view\.php\?id=\d+$/.test(entry.url)) return;
      cancelWebwork();
      const task = { entry, url: entry.url, message: '正在自动识别 WeBWorK 截止时间…', reveal: false };
      const script = '(' + readWebworkPage.toString() + ')(' + webworkDue.toString() + ')';
      const started = Date.now();
      const until = started + 5 * 60000;
      async function scan() {
        if (ww.task !== task) return;
        if (Date.now() >= until) {
          task.message = '识别超时，请重新打开课程并停留在 WeBWorK 作业列表。';
          notifyWebwork();
          return;
        }
        const selected = task.view;
        if (selected) {
          try {
            const data = await selected.executeJavaScript(script);
            if (ww.task !== task || task.view !== selected) return;
            if (data?.items && (data.items.length || (data.ready && !data.unmatched))) {
              const expected = String(entry.course).match(/^\s*(\d{8})\b/)?.[1];
              if (!expected || data.courseCode !== expected) {
                task.message = 'WeBWorK 课程编号不匹配，未合并。';
                task.reveal = true;
                notifyWebwork();
              } else {
                ww.snapshots.set(entry.url, data.items);
                ww.updated.set(entry.url, Date.now());
                cancelWebwork();
                return;
              }
            }
            const message = data?.items && data.items.length ? '' : data && data.blocked ? '检测到嵌入页。请在 DSH 浏览器中将作业列表单独打开。' :
              data ? '暂未读到未来截止时间，请确认登录后显示的是作业列表。' : '';
            if (message && task.message !== message) { task.message = message; notifyWebwork(); }
          } catch { /* Loading or navigating. No raw page errors go to logs. */ }
        }
        if (ww.task !== task) return;
        if (!task.reveal && Date.now() - started > 10000) {
          task.reveal = true;
          task.message = '等待 WeBWorK 作业列表。如果学校要求重新验证，请在右侧登录。';
          notifyWebwork();
        }
        task.timer = setTimeout(scan, 1600);
      }
      task.scan = () => {
        if (ww.task !== task) return;
        clearTimeout(task.timer);
        void scan();
      };
      ww.task = task;
      notifyWebwork();
    }

    let workspaceList = null;
    function browserWorkspaceKey() {
      const id = getDshSessionId?.();
      const workspace = id && workspaceList?.getSnapshot()?.items?.find(item => item.sessionIds?.includes(id));
      return workspace ? 'cwd:' + workspace.path : 'session:' + (id || 'gtiit-webwork');
    }

    function BrowserPane({ task, reopen, close }) {
      const host = React.useRef(null);
      const [address, setAddress] = React.useState('正在打开…');
      const [wide, setWide] = React.useState(false);
      React.useEffect(() => {
        const desktop = globalThis.dshDesktop;
        const bridge = desktop?.protocolVersion === 1 && desktop.browser;
        let disposed = false, lease, unsubscribe, view;
        const failure = () => {
          if (disposed) return;
          setAddress('加载失败，请重试或关闭后重新打开');
          task.reveal = true; notifyWebwork();
        };
        const release = () => {
          unsubscribe?.();
          unsubscribe = null;
          view?.remove();
          if (task.view === view) task.view = null;
          if (lease) Promise.resolve(bridge.release(lease)).catch(() => {});
          lease = null;
        };
        async function mount() {
          if (!bridge) throw new Error('Desktop browser unavailable');
          const guest = await bridge.acquire(browserWorkspaceKey());
          lease = guest.lease;
          if (disposed) { release(); return; }
          view = document.createElement('webview');
          view.setAttribute('name', lease);
          view.setAttribute('partition', guest.partition);
          view.setAttribute('allowpopups', '');
          view.setAttribute('src', 'about:blank#' + lease);
          view.style.cssText = 'display:flex;flex:1;min-width:0;min-height:0;width:100%;height:100%';
          const navigate = url => {
            if (disposed) return;
            try {
              if (new URL(url).protocol !== 'https:') return failure();
              view.loadURL(url).catch(error => { if (error?.code !== 'ERR_ABORTED') failure(); });
            } catch { failure(); }
          };
          unsubscribe = bridge.onOpenRequested(lease, navigate);
          view.addEventListener('dom-ready', () => navigate(task.url), { once: true });
          view.addEventListener('did-navigate', event => {
            if (!disposed && event.url.startsWith('https://')) setAddress(new URL(event.url).origin);
          });
          view.addEventListener('did-fail-load', event => {
            if (event.isMainFrame && event.errorCode !== -3) failure();
          });
          host.current.appendChild(view);
          task.view = view;
          task.scan();
        }
        mount().catch(() => { release(); failure(); });
        return () => { disposed = true; clearTimeout(task.timer); release(); };
      }, [task]);
      const btn = (label, onClick) => h('button', { type: 'button', className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', onClick }, label);
      return h('aside', { className: !task.reveal ? 'gtiit-ww-pending' : 'gtiit-ww-pane',
        style: !task.reveal ? { position: 'fixed', left: -1200, top: 0, width: 950, height: 760, display: 'flex', flexDirection: 'column', pointerEvents: 'none' } : { flexBasis: wide ? '62%' : '48%' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, padding: 10, flexWrap: 'wrap' } },
          h('strong', null, 'WeBWorK'),
          h('span', { style: { flex: '1 1 130px', overflowWrap: 'anywhere', fontSize: 12 } }, address),
          btn('重新打开', reopen),
          btn(wide ? '还原' : '加宽', () => setWide(!wide)),
          btn('关闭', close)),
        h('div', { ref: host, style: { display: 'flex', flex: 1, minHeight: 0 } }));
    }

    function InlineBrowserPane({ url, title, close }) {
      const host = React.useRef(null);
      const [address, setAddress] = React.useState('正在打开…');
      React.useEffect(() => {
        const desktop = globalThis.dshDesktop;
        const bridge = desktop?.protocolVersion === 1 && desktop.browser;
        let disposed = false;
        let lease = null;
        let view = null;
        let unsubscribe = null;
        const fail = (message) => {
          if (!disposed) setAddress(message);
        };
        const release = () => {
          unsubscribe?.();
          unsubscribe = null;
          view?.remove();
          if (lease) Promise.resolve(bridge.release(lease)).catch(() => {});
          lease = null;
          view = null;
        };
        const navigate = (target) => {
          if (disposed || !view) return;
          try {
            const parsed = new URL(String(target));
            if (parsed.protocol !== 'https:') throw new Error('仅允许打开 HTTPS 页面');
            view.loadURL(parsed.href).catch(() => fail('页面加载失败，请重试'));
          } catch {
            fail('页面地址无效');
          }
        };
        async function mount() {
          if (!bridge) throw new Error('当前环境没有可用的 DSH 内置浏览器');
          const guest = await bridge.acquire(browserWorkspaceKey());
          lease = guest.lease;
          if (disposed) { release(); return; }
          view = document.createElement('webview');
          view.setAttribute('name', lease);
          view.setAttribute('partition', guest.partition);
          view.setAttribute('allowpopups', '');
          view.setAttribute('src', 'about:blank#' + lease);
          view.style.cssText = 'display:flex;flex:1;min-width:0;min-height:0;width:100%;height:100%';
          unsubscribe = bridge.onOpenRequested(lease, navigate);
          view.addEventListener('dom-ready', () => navigate(url), { once: true });
          view.addEventListener('did-navigate', (event) => {
            if (!disposed && event.url.startsWith('https://')) setAddress(new URL(event.url).origin);
          });
          view.addEventListener('did-fail-load', (event) => {
            if (event.isMainFrame && event.errorCode !== -3) fail('页面加载失败，请重试');
          });
          host.current?.appendChild(view);
        }
        mount().catch((failure) => {
          release();
          fail(failure?.message || '内置浏览器不可用');
        });
        return () => { disposed = true; release(); };
      }, [url]);
      return h('aside', { className: 'gtiit-inline-browser' },
        h('div', { className: 'gtiit-inline-browser-head' },
          h('strong', null, title || '内置浏览器'),
          h('span', { className: 'gtiit-inline-browser-address', title: address }, address),
          h('button', { type: 'button', className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', onClick: close }, '关闭')),
        h('div', { ref: host, className: 'gtiit-inline-browser-host' }));
    }

    function deadlineTitle(event, fallback) {
      const title = cleanText(event.name || '') || fallback;
      return (String(event.id).startsWith('ww:') || event.webwork === true || /webwork/i.test(title)) &&
        REMINDER_KINDS.has(event.kind)
        ? h('mark', { style: { background: '#ffef62', color: '#272100', padding: '1px 4px', borderRadius: 3, boxDecorationBreak: 'clone' } }, title)
        : title;
    }

    function nextWebworkEntry(entries, attempted, refresh) {
      return entries.find(entry => !attempted.has(entry.url) &&
        (refresh || !ww.updated.has(entry.url) || Date.now() - ww.updated.get(entry.url) >= 15 * 60000));
    }

    function SchoolPanel() {
      const [phase, setPhase] = React.useState('loading');
      const [profile, setProfile] = React.useState(null);
      const [runtime, setRuntime] = React.useState({ platform: '', isMac: false, mailSupported: true, pdfExportSupported: true, pdfBrowser: '' });
      const [courses, setCourses] = React.useState([]);
      const [form, setForm] = React.useState({ username: '', password: '', remember: true });
      const [inlineBrowser, setInlineBrowser] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState('');
      const [tab, setTab] = React.useState('overview');
      const [openGroup, setOpenGroup] = React.useState(null);
      const [openCourse, setOpenCourse] = React.useState(null);
      const [contents, setContents] = React.useState({});
      const [selection, setSelection] = React.useState({});
      const [downloading, setDownloading] = React.useState(null);
      const [notice, setNotice] = React.useState('');
      const [moodleEvents, setEvents] = React.useState({ status: 'idle', list: [], error: '' });
      const [fileFilter, setFileFilter] = React.useState('all');
      const [downloadDir, setDownloadDir] = React.useState('');
      const [lastDownload, setLastDownload] = React.useState(null);
      const [settingsDir, setSettingsDir] = React.useState('');
      const [settingsInput, setSettingsInput] = React.useState('');
      const [settingsBusy, setSettingsBusy] = React.useState(false);
      const [manualEvents, setManualEvents] = React.useState([]);
      const [draft, setDraft] = React.useState({ name: '', when: '', course: '' });
      const [ignoredIds, setIgnoredIds] = React.useState([]);
      const [ignoredEvents, setIgnoredEvents] = React.useState([]);
      const owner = Number(profile && profile.userid) || 0;
      const [wwRevision, setWwRevision] = React.useState(0);
      const openInlineBrowser = React.useCallback((url, title) => {
        if (!/^https:\/\//i.test(String(url || ''))) return;
        setInlineBrowser({ url: String(url), title: title || '内置浏览器' });
      }, []);
      React.useEffect(() => {
        if (phase === 'login' && !inlineBrowser) {
          openInlineBrowser('https://moodle.gtiit.edu.cn/moodle/login/index.php', 'Moodle 登录');
        }
      }, [phase, inlineBrowser, openInlineBrowser]);
      React.useEffect(() => {
        if (phase === 'login') resetWebwork(0);
        else if (owner && ww.owner !== owner) resetWebwork(owner);

        const refresh = () => setWwRevision(n => n + 1);
        ww.listeners.add(refresh);
        return () => ww.listeners.delete(refresh);
      }, [phase, owner]);
      const events = React.useMemo(() => {
        if (!owner || owner !== ww.owner || !ww.snapshots.size) return moodleEvents;
        return { ...moodleEvents, list: mergeWebworkRows(moodleEvents.list, moodleEvents.webworkEntries || [], ww.snapshots, ignoredEvents.filter(item => ignoredIds.includes(String(item.id)))) };
      }, [moodleEvents, owner, wwRevision, ignoredEvents, ignoredIds]);
      const [showIgnored, setShowIgnored] = React.useState(false);
      const wwAttempts = React.useRef(new Set());
      React.useEffect(() => {
        if (tab !== 'schedule' || phase !== 'ready' || !owner || owner !== ww.owner) {
          wwAttempts.current.clear();
          if (ww.task) cancelWebwork();
          return;
        }
        if (moodleEvents.status !== 'ready') {
          wwAttempts.current.clear();
          return;
        }
        if (!globalThis.dshDesktop?.browser || ww.task) return;
        const next = nextWebworkEntry(moodleEvents.webworkEntries || [], wwAttempts.current, moodleEvents.forceWebwork);
        if (next) {
          wwAttempts.current.add(next.url);
          openWebwork(next, owner);
        }
      }, [phase, tab, owner, moodleEvents, wwRevision]);
      const [scheduleCourse, setScheduleCourse] = React.useState('all');
      const [scheduleStatus, setScheduleStatus] = React.useState('upcoming');
      const [scheduleExpanded, setScheduleExpanded] = React.useState({});
      const [preferences, setPreferences] = React.useState(PREFERENCES_DEFAULT);
      const [library, setLibrary] = React.useState({ status: 'idle', list: [], error: '' });
      const [libraryFilter, setLibraryFilter] = React.useState('all');
      const [libraryFormatFilter, setLibraryFormatFilter] = React.useState('all');
      const [libraryCourseId, setLibraryCourseId] = React.useState(null);
      const [analytics, setAnalytics] = React.useState({ status: 'idle', data: null, error: '' });
      const [vibeBusy, setVibeBusy] = React.useState(false);
      const [sync, setSync] = React.useState(null);
      const [syncBusy, setSyncBusy] = React.useState(false);
      const [repairBusy, setRepairBusy] = React.useState(false);
      const [subscriptions, setSubscriptions] = React.useState({ status: 'idle', data: null, error: '' });
      const [learningView, setLearningView] = React.useState({ status: 'idle', data: null, error: '' });
      const [studyBusy, setStudyBusy] = React.useState('');
      const [studyPicked, setStudyPicked] = React.useState({});
      const [learningPane, setLearningPane] = React.useState('materials');
      const [mistakePicked, setMistakePicked] = React.useState({});
      const [previewBusy, setPreviewBusy] = React.useState('');
      const [previewUnit, setPreviewUnit] = React.useState('');
      const [mistakeBusy, setMistakeBusy] = React.useState(false);
      const [reportBusy, setReportBusy] = React.useState(false);
      const [portal, setPortal] = React.useState({ status: 'idle', data: null, error: '' });
      const [portalBusy, setPortalBusy] = React.useState(false);
      const [portalOpenNotice, setPortalOpenNotice] = React.useState('');
      const [mail, setMail] = React.useState({ status: 'idle', data: null, error: '' });
      const [mailDraft, setMailDraft] = React.useState(null);
      const [mailAnalysisDraft, setMailAnalysisDraft] = React.useState(null);
      const [mailAiKey, setMailAiKey] = React.useState('');
      const [mailTestResult, setMailTestResult] = React.useState(null);
      const [mailBusy, setMailBusy] = React.useState('');
      const [mailRange, setMailRange] = React.useState(() => defaultMailHistoryRange());
      const portalAutoTried = React.useRef(false);
      const catalogAutoRequested = React.useRef(false);
      const lastSyncSeen = React.useRef(0);

      const groups = React.useMemo(() => buildGroups(courses), [courses]);
      const groupSeeded = React.useRef(false);
      React.useEffect(() => {
        if (groupSeeded.current || groups.length === 0) return;
        groupSeeded.current = true;
        setOpenGroup(groups[0].key);
      }, [groups]);

      const bootstrap = React.useCallback(async () => {
        setPhase('loading');
        setError('');
        setNotice('');
        try {
          const status = await callApi('/status');
          if (status && status.warning) setNotice(String(status.warning));
          if (status && status.runtime) setRuntime(Object.assign({ platform: '', isMac: false, mailSupported: true, pdfExportSupported: true, pdfBrowser: '' }, status.runtime));
          if (!status || status.loggedIn !== true) {
            setPhase('login');
            return;
          }
          if (status.downloadDir) setDownloadDir(status.downloadDir);
          setProfile(status.profile || null);
          const data = await callApi('/courses');
          setCourses(Array.isArray(data.courses) ? data.courses : []);
          const [settings, subscriptionResult] = await Promise.all([
            callApi('/settings').catch(() => null),
            callApi('/subscriptions').catch(() => null),
          ]);
          if (settings && settings.preferences) setPreferences(Object.assign({}, PREFERENCES_DEFAULT, settings.preferences));
          if (settings && settings.sync) {
            setSync(settings.sync);
            lastSyncSeen.current = Number(settings.sync.lastSyncAt) || 0;
          }
          if (subscriptionResult) setSubscriptions({ status: 'ready', data: subscriptionResult, error: '' });
          setLearningView({ status: 'idle', data: null, error: '' });
          catalogAutoRequested.current = false;
          setPhase('ready');
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            return;
          }
          setError((failure && failure.message) || '无法连接本地服务');
          setPhase('error');
        }
      }, []);

      React.useEffect(() => {
        bootstrap();
      }, [bootstrap]);

      const loadPortal = React.useCallback(async (force) => {
        setPortal((previous) => ({
          status: 'loading',
          data: previous && previous.data ? previous.data : null,
          error: '',
        }));
        try {
          const data = await callApi('/portal/dashboard' + (force ? '?refresh=1' : ''));
          setPortal({ status: 'ready', data: data || {}, error: '' });
          return data || { connected: false };
        } catch (failure) {
          setPortal((previous) => ({
            status: 'error',
            data: previous && previous.data ? previous.data : null,
            error: (failure && failure.message) || '学生门户数据读取失败',
          }));
          return null;
        }
      }, []);

      const importPortalSession = async () => {
        if (portalBusy) return false;
        setPortalBusy(true);
        setPortal((previous) => ({ status: previous.status, data: previous.data, error: '' }));
        try {
          const webviews = Array.from(document.querySelectorAll('webview'));
          if (webviews.length === 0) {
            throw new Error('没有找到 DSH 内置浏览器。请先在该浏览器中打开并登录学生门户。');
          }
          let portalPageFound = false;
          let credential = null;
          for (const view of webviews) {
            let href = '';
            try { href = String(view.getURL ? view.getURL() : ''); } catch (failure) {}
            if (!/^https:\/\/students\.gtiit\.edu\.cn(?:\/|$)/i.test(href)) continue;
            portalPageFound = true;
            let found = null;
            try {
              found = await view.executeJavaScript(`(() => {
                const matches = [];
                for (let index = 0; index < sessionStorage.length; index++) {
                  const raw = sessionStorage.getItem(sessionStorage.key(index)) || '';
                  try {
                    const item = JSON.parse(raw);
                    const target = item && typeof item.target === 'string' ? item.target : '';
                    const expiry = Number(item && item.expiresOn);
                    if (item && item.credentialType === 'AccessToken' && typeof item.secret === 'string'
                      && target.includes('consume-slcm-api-scope') && Number.isFinite(expiry)
                      && expiry * 1000 > Date.now()) {
                      matches.push({ accessToken: item.secret, expiresAt: expiry * 1000 });
                    }
                  } catch (failure) {}
                }
                matches.sort((left, right) => right.expiresAt - left.expiresAt);
                return matches[0] || null;
              })()`, false);
            } catch (failure) {}
            if (found && typeof found.accessToken === 'string') {
              const expiresAt = Number(found.expiresAt);
              if (Number.isFinite(expiresAt) && (!credential || expiresAt > credential.expiresAt)) {
                credential = { accessToken: found.accessToken, expiresAt };
              }
            }
          }
          if (!credential) {
            if (!portalPageFound) throw new Error('请先在 DSH 内置浏览器打开并登录学生门户 https://students.gtiit.edu.cn/ ，再回来读取。');
            throw new Error('学生门户页面已打开，但没有找到有效登录态。请确认页面仍处于登录状态并刷新后再试。');
          }
          const data = await callApi('/portal/session', { accessToken: credential.accessToken, expiresAt: credential.expiresAt });
          setPortal({ status: 'ready', data: data || {}, error: '' });
          setNotice('已从 DSH 内置浏览器读取学生门户的只读数据。');
          return true;
        } catch (failure) {
          const message = (failure && failure.message) || '读取学生门户失败，请稍后重试';
          setPortal((previous) => ({ status: previous.status, data: previous.data, error: message }));
          return false;
        } finally {
          setPortalBusy(false);
        }
      };

      const disconnectPortal = async () => {
        if (portalBusy) return;
        setPortalBusy(true);
        try {
          const data = await callApi('/portal/disconnect', {});
          setPortal({ status: 'ready', data: data || { connected: false, stale: false, data: null }, error: '' });
          setNotice(data && data.stale
            ? '已断开门户连接；上次同步的学情概览已保留。'
            : '已断开门户连接。');
        } catch (failure) {
          setPortal((previous) => ({
            status: previous.status,
            data: previous.data,
            error: (failure && failure.message) || '断开学生门户失败',
          }));
        } finally {
          setPortalBusy(false);
        }
      };

      const clearPortalSnapshot = async () => {
        if (portalBusy) return false;
        setPortalBusy(true);
        try {
          const data = await callApi('/portal/snapshot/clear', {});
          setPortal({ status: 'ready', data: data || { connected: false, stale: false, data: null }, error: '' });
          setNotice('已清除保存的学生门户概览快照。');
          return true;
        } catch (failure) {
          setPortal((previous) => ({
            status: previous.status,
            data: previous.data,
            error: (failure && failure.message) || '清除学生门户概览快照失败',
          }));
          return false;
        } finally {
          setPortalBusy(false);
        }
      };

      const refreshOverview = async () => {
        if (portalBusy) return;
        setPortalBusy(true);
        const courseTask = callApi('/courses?refresh=1').then((data) => {
          if (data && Array.isArray(data.courses)) setCourses(data.courses);
        }).catch((failure) => {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
          } else {
            setNotice('刷新 Moodle 课程失败：' + ((failure && failure.message) || '未知错误'));
          }
        });
        await Promise.allSettled([loadPortal(true), loadEvents(true), courseTask]);
        setPortalBusy(false);
      };

      const openPortalForLogin = async () => {
        setPortalOpenNotice('');
        if (!globalThis.dshDesktop?.browser) {
          setPortalOpenNotice('当前没有可用的 DSH 内置浏览器入口。请确认使用 DSH 桌面端且右侧浏览器已启用，再重试。');
          return;
        }
        openInlineBrowser('https://students.gtiit.edu.cn/', '学生门户登录');
        setPortalOpenNotice('已在插件右侧打开学生门户。请在右侧登录，完成后点击“读取最新门户数据”。');
      };

      // Every transient notice closes itself after 30 seconds. Durable state
      // (connection badge, offline snapshot, sync status, urgent DDL banner)
      // is rendered separately and never timed out by this effect.
      React.useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => {
          setNotice((current) => current === notice ? '' : current);
        }, 30000);
        return () => clearTimeout(timer);
      }, [notice]);

      React.useEffect(() => {
        if (!portalOpenNotice) return undefined;
        const timer = setTimeout(() => {
          setPortalOpenNotice((current) => current === portalOpenNotice ? '' : current);
        }, 30000);
        return () => clearTimeout(timer);
      }, [portalOpenNotice]);

      React.useEffect(() => {
        if (!lastDownload) return undefined;
        const timer = setTimeout(() => {
          setLastDownload((current) => current === lastDownload ? null : current);
        }, 30000);
        return () => clearTimeout(timer);
      }, [lastDownload]);

      const loadEvents = React.useCallback(async (force) => {
        setEvents((previous) => ({ status: 'loading', list: previous.list, error: '' }));
        try {
          const nowSeconds = Math.floor(Date.now() / 1000);
          const query = '?from=' + (nowSeconds - EVENT_HISTORY_SECONDS) + '&to=' + (nowSeconds + EVENT_WINDOW_SECONDS) + (force === true ? '&refresh=1' : '');
          const [data, manual, ignored] = await Promise.all([
            callApi('/events' + query),
            callApi('/manual-events'),
            callApi('/ignored-events'),
          ]);
          setManualEvents(Array.isArray(manual.events) ? manual.events : []);
          setIgnoredIds(Array.isArray(ignored.ids) ? ignored.ids : []);
          setIgnoredEvents(Array.isArray(ignored.events) ? ignored.events : []);
          const sources = data.sources && typeof data.sources === 'object' ? data.sources : {};
          const calendarState = String(sources.calendar || '');
          const webworkCalendarState = String(sources.webworkCalendar || '');
          const webworkEntriesState = String(sources.webworkEntries || '');
          setEvents({
            status: 'ready',
            list: Array.isArray(data.events) ? data.events : [],
            fetchedAt: Number(data.fetchedAt) || 0,
            forceWebwork: force === true,
            webworkEntries: Array.isArray(data.webworkEntries) ? data.webworkEntries : [],
            calendarIncomplete: /failed|partial/.test(calendarState) ||
              (webworkCalendarState !== '' && webworkCalendarState !== 'ok'),
            entriesIncomplete: webworkEntriesState !== '' && webworkEntriesState !== 'ok',
            error: '',
          });
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            return;
          }
          setEvents({ status: 'failed', list: [], error: (failure && failure.message) || '读取日程失败' });
        }
      }, []);

      const loadAnalytics = React.useCallback(async (force) => {
        setAnalytics((previous) => ({ status: 'loading', data: previous.data, error: '' }));
        try {
          const data = await callApi('/analytics' + (force === true ? '?refresh=1' : ''));
          setAnalytics({ status: 'ready', data: data && typeof data === 'object' ? data : null, error: '' });
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            return;
          }
          setAnalytics({ status: 'failed', data: null, error: (failure && failure.message) || '读取学情分析失败' });
        }
      }, []);

      const loadSubscriptions = React.useCallback(async () => {
        setSubscriptions((previous) => ({ status: 'loading', data: previous.data, error: '' }));
        try {
          const data = await callApi('/subscriptions');
          setSubscriptions({ status: 'ready', data: data && typeof data === 'object' ? data : null, error: '' });
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            return;
          }
          setSubscriptions({ status: 'failed', data: null, error: (failure && failure.message) || '读取资料订阅失败' });
        }
      }, []);

      const loadLearningView = React.useCallback(async () => {
        setLearningView((previous) => ({ status: 'loading', data: previous.data, error: '' }));
        try {
          const data = await callApi('/learning');
          setLearningView({ status: 'ready', data: data && typeof data === 'object' ? data : null, error: '' });
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            return;
          }
          setLearningView({ status: 'failed', data: null, error: (failure && failure.message) || '读取学习资料失败' });
        }
      }, []);

      const refreshCatalog = React.useCallback(async (announce) => {
        setSyncBusy(true);
        try {
          const result = await callApi('/sync', { catalogOnly: true });
          if (result && typeof result === 'object') setSync(result);
          await Promise.all([loadSubscriptions(), loadLearningView()]);
          if (announce === true) setNotice('资料目录已更新。');
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            return;
          }
          setNotice('刷新资料目录失败：' + ((failure && failure.message) || '未知错误'));
        } finally {
          setSyncBusy(false);
        }
      }, [loadSubscriptions, loadLearningView]);

      React.useEffect(() => {
        if (phase !== 'ready' || catalogAutoRequested.current) return;
        catalogAutoRequested.current = true;
        refreshCatalog(false);
      }, [phase, refreshCatalog]);

      const markSubscriptionSelected = (unitId, selected) => {
        setSubscriptions((previous) => {
          const data = previous && previous.data;
          if (!data || !Array.isArray(data.units)) return previous;
          return {
            ...previous,
            data: {
              ...data,
              units: data.units.map((item) => item.id === unitId ? { ...item, selected: selected } : item),
            },
          };
        });
      };

      const toggleSubscription = async (unit) => {
        const busyKey = 'sub:' + unit.id;
        if (studyBusy !== '') return;
        const nextSelected = !unit.selected;
        // A controlled checkbox must change on the click itself. Waiting for
        // the request + sync round-trip made the tick disappear for a moment
        // and look as if the box could not be checked.
        markSubscriptionSelected(unit.id, nextSelected);
        setStudyBusy(busyKey);
        setNotice('');
        try {
          const data = await callApi('/subscriptions', { unitId: unit.id, selected: nextSelected });
          setSubscriptions({ status: 'ready', data: data && typeof data === 'object' ? data : null, error: '' });
          await loadLearningView();
          if (unit.selected) {
            setStudyPicked((previous) => {
              const next = Object.assign({}, previous);
              for (const key of Object.keys(next)) if (next[key].unitId === unit.id) delete next[key];
              return next;
            });
          }
          setNotice(unit.selected
            ? '已取消订阅：' + unit.title + '。已经下载的旧文件不会自动删除。'
            : '已订阅：' + unit.title + '。已加入自动下载队列，稍后会自动保存新文件。');
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            return;
          }
          setNotice('修改资料订阅失败：' + ((failure && failure.message) || '未知错误'));
          markSubscriptionSelected(unit.id, unit.selected);
        } finally {
          setStudyBusy('');
        }
      };

      const toggleAutoSubscriptionSection = async (units, sectionName) => {
        if (studyBusy !== '' || !Array.isArray(units) || units.length === 0) return;
        const previousData = subscriptions.data;
        if (!previousData || !Array.isArray(previousData.units)) return;
        const sectionKey = units[0].autoSectionKey || '';
        if (sectionKey === '') return;
        const previousRules = Array.isArray(previousData.autoSections) ? previousData.autoSections : [];
        const nextEnabled = !previousRules.includes(sectionKey);
        // Optimistic, controlled-checkbox update: enabling covers the whole
        // section immediately; disabling only removes the rule and keeps every
        // current subscription exactly as it is.
        const optimisticRules = nextEnabled
          ? Array.from(new Set([...previousRules, sectionKey]))
          : previousRules.filter((key) => key !== sectionKey);
        setSubscriptions({
          status: 'ready',
          error: '',
          data: {
            ...previousData,
            autoSections: optimisticRules,
            units: previousData.units.map((item) => item.autoSectionKey === sectionKey
              ? { ...item, autoSubscribed: nextEnabled, selected: nextEnabled ? true : item.selected }
              : item),
          },
        });
        setStudyBusy('subauto:' + sectionKey);
        setNotice('');
        try {
          const data = await callApi('/subscriptions', { unitId: units[0].id, autoSection: true, selected: nextEnabled });
          setSubscriptions({ status: 'ready', data: data && typeof data === 'object' ? data : null, error: '' });
          await loadLearningView();
          setNotice(nextEnabled
            ? '已开启持续自动订阅：' + (sectionName || '本节') + '。当前 ' + units.length + ' 个资料组已订阅；以后本课程该章节新增的资料组也会自动勾选并按下载偏好下载。'
            : '已关闭持续自动订阅：' + (sectionName || '本节') + '。以后新增的资料组不会再自动勾选；目前已订阅的资料组和已下载的文件都会保留。');
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            return;
          }
          setSubscriptions({ status: 'ready', data: previousData, error: '' });
          setNotice('修改持续自动订阅失败：' + ((failure && failure.message) || '未知错误'));
        } finally {
          setStudyBusy('');
        }
      };

      const toggleStudyFile = (unitId, url) => {
        const key = unitId + '\u0000' + url;
        setStudyPicked((previous) => {
          const next = Object.assign({}, previous);
          if (next[key]) delete next[key];
          else next[key] = { unitId, url };
          return next;
        });
      };

      const toggleStudyUnit = (unit, files, checked) => {
        setStudyPicked((previous) => {
          const next = Object.assign({}, previous);
          for (const file of files) {
            const key = unit.id + '\u0000' + file.url;
            if (checked) next[key] = { unitId: unit.id, url: file.url };
            else delete next[key];
          }
          return next;
        });
      };

      const startSubscriptionStudy = async () => {
        if (studyBusy) return;
        const items = Object.keys(studyPicked).map((key) => studyPicked[key]).filter((item) => item && item.unitId && item.url);
        if (items.length === 0) {
          setNotice('请先勾选至少一个已经下载的资料文件，再开始学习。');
          return;
        }
        if (typeof openNewDshConversation !== 'function') {
          setNotice('当前 DSH 版本不支持新建对话，请更新 DeepSeek Harness 后再开始学习。');
          return;
        }
        setStudyBusy('study:selection');
        setNotice('');
        try {
          const sessionId = await openNewDshConversation();
          const result = await callApi('/study/start', {
            sessionId, engine: 'vibe',
            language: preferences.studyLanguage || 'english',
            items: items.map((item) => ({ unitId: item.unitId, url: item.url })),
          });
          setNotice((result && result.message) || '已把勾选的资料交给学习引擎。');
          setStudyPicked({});
          await loadLearningView();
          await loadSubscriptions();
          if (typeof openDshConversation === 'function') await openDshConversation();
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后再开始学习。');
          } else {
            setNotice('开始学习失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setStudyBusy('');
        }
      };

      const startLecture = async () => {
        if (studyBusy) return;
        const items = Object.keys(studyPicked).map((key) => studyPicked[key]).filter((item) => item && item.unitId && item.url);
        if (items.length === 0) {
          setNotice('请先勾选至少一个已经下载的资料文件，再创建讲义。');
          return;
        }
        if (typeof openNewDshConversation !== 'function') {
          setNotice('当前 DSH 版本不支持新建对话，请更新 DeepSeek Harness 后再创建讲义。');
          return;
        }
        setStudyBusy('study:selection');
        setNotice('');
        try {
          const sessionId = await openNewDshConversation('lecture');
          const result = await callApi('/lecture/start', {
            sessionId, engine: 'dsh', language: preferences.lectureLanguage || 'bilingual',
            items: items.map((item) => ({ unitId: item.unitId, url: item.url })),
          });
          setNotice((result && result.message) || '已把勾选的资料交给讲义生成器。');
          setStudyPicked({});
          await loadLearningView();
          if (typeof openDshConversation === 'function') await openDshConversation();
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后再创建讲义。');
          } else {
            setNotice('创建讲义失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setStudyBusy('');
        }
      };

      const startAnalyticsStudy = async (engine = 'dsh') => {
        if (vibeBusy) return;
        if (typeof openNewDshConversation !== 'function') {
          setNotice('当前 DSH 版本不支持新建对话，请更新 DeepSeek Harness 后再开始学习。');
          return;
        }
        setVibeBusy(true);
        setNotice('');
        try {
          const sessionId = await openNewDshConversation();
          const result = await callApi(engine === 'vibe' ? '/vibe-study' : '/lecture/start', engine === 'vibe' ? { sessionId } : { sessionId, engine: 'dsh' });
          if (result && result.ok) {
            setNotice(result.message || '已把学情概览交给当前 DSH 对话。');
            if (typeof openDshConversation === 'function') await openDshConversation();
          }
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后再开始学习。');
          } else {
            setNotice('生成学习辅助失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setVibeBusy(false);
        }
      };

      const startMistakeAnalysis = async (keys = []) => {
        if (mistakeBusy) return;
        if (!Array.isArray(keys) || keys.length === 0) {
          setNotice('请先勾选至少一个错题或薄弱项，再开始复习。');
          return;
        }
        if (typeof openNewDshConversation !== 'function') {
          setNotice('当前 DSH 版本不支持新建对话，请更新 DeepSeek Harness 后再解析错题。');
          return;
        }
        setMistakeBusy(true);
        setNotice('');
        try {
          const sessionId = await openNewDshConversation();
          const result = await callApi('/mistakes/learn', {
            sessionId,
            engine: 'vibe',
            language: preferences.studyLanguage || 'english',
            keys,
          });
          if (result && result.ok) {
            setNotice(result.message || '已把勾选的错题证据交给当前 DSH 对话。');
            if (typeof openDshConversation === 'function') await openDshConversation();
          }
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后再解析错题。');
          } else {
            setNotice('解析错题失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setMistakeBusy(false);
        }
      };

      const loadLibrary = React.useCallback(async () => {
        setLibrary((previous) => ({ status: 'loading', list: previous.list, error: '' }));
        try {
          const data = await callApi('/library');
          setLibrary({ status: 'ready', list: Array.isArray(data.downloads) ? data.downloads : [], error: '' });
          if (Number(data.removed) > 0) {
            setNotice('已从下载库移除 ' + Number(data.removed) + ' 条本地已不存在的文件记录。');
          }
        } catch (failure) {
          setLibrary({ status: 'failed', list: [], error: (failure && failure.message) || '读取下载库失败' });
        }
      }, []);

      const previewFile = async (courseId, file) => {
        if (!file || !file.url || previewBusy !== '') return;
        const key = String(courseId) + '\u0000' + String(file.url);
        setPreviewBusy(key);
        setNotice('');
        try {
          const result = await callApi('/preview', { courseId: Number(courseId), url: file.url });
          if (result && result.downloadedNow) await Promise.all([loadLibrary(), loadLearningView()]);
          setNotice(result && result.openedAs === 'folder'
            ? '已保存到本地。这个文件类型无法由系统直接打开，已打开所在文件夹。'
            : '已保存到本地并用系统默认程序打开：' + ((result && result.name) || file.name || '文件'));
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后再预览。');
          } else {
            setNotice('打开文件失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setPreviewBusy('');
        }
      };

      const jumpLink = (url, label, className, key) => {
        const resolved = /^https?:\/\//i.test(String(url || '')) ? String(url) : '';
        const classes = 'dsh-gtiit-jumplink' + (className ? ' ' + className : '');
        if (resolved === '') return h('span', { key: key, className: className || undefined }, label);
        return h('button', {
          key: key,
          type: 'button',
          className: classes,
          onClick: () => openInlineBrowser(resolved, 'Moodle 页面'),
          title: '在右侧内置浏览器打开 Moodle 页面',
        }, label);
      };

      // Feedback PDFs live behind Moodle's authenticated webservice. Opening
      // raw fileurl in a new browser tab loses the plugin token and shows a
      // Moodle error. Ask the host to download with its session and reveal the
      // saved local file instead. Only URLs already present in current mistake
      // evidence are accepted by the host.
      const openMistakeFeedback = async (courseId, courseName, file, kind) => {
        if (!file || previewBusy !== '') return;
        const url = file.url || file.fileurl || '';
        const isOriginal = kind === 'original';
        const label = isOriginal ? '原题附件' : '批改附件';
        if (!url) {
          setNotice('这条记录没有可读取的' + label + '地址，请刷新错题后重试。');
          return;
        }
        const key = (isOriginal ? 'original:' : 'feedback:') + '\u0000' + url;
        setPreviewBusy(key);
        setNotice('');
        try {
          const result = await callApi('/mistakes/attachment', {
            courseId: Number(courseId) || 0,
            courseName: String(courseName || ''),
            url,
            kind: isOriginal ? 'original' : 'feedback',
          });
          if (result && result.downloadedNow) await Promise.all([loadLibrary(), loadAnalytics(false)]);
          setNotice(result && result.openedAs === 'folder'
            ? label + '已保存到本地，但系统无法直接打开这个文件类型，已打开所在文件夹。'
            : '已打开' + label + '：' + ((result && result.name) || file.name || label));
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后再打开' + label + '。');
          } else {
            setNotice('打开' + label + '失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setPreviewBusy('');
        }
      };

      const syncNow = React.useCallback(async (retryRemoved = false) => {
        setSyncBusy(true);
        setSync((previous) => Object.assign({}, previous || {}, {
          status: 'syncing',
          active: true,
          message: '正在刷新所选学期范围的订阅资料、下载和学情数据…',
        }));
        try {
          const result = await callApi('/sync', { retryRemoved: retryRemoved === true });
          setSync(result || null);
          lastSyncSeen.current = Number(result && result.lastSyncAt) || lastSyncSeen.current;
          const [courseData, libraryData, subscriptionData, learningData] = await Promise.all([
            callApi('/courses').catch(() => null),
            callApi('/library').catch(() => null),
            callApi('/subscriptions').catch(() => null),
            callApi('/learning').catch(() => null),
          ]);
          if (courseData && Array.isArray(courseData.courses)) setCourses(courseData.courses);
          if (libraryData && Array.isArray(libraryData.downloads)) setLibrary({ status: 'ready', list: libraryData.downloads, error: '' });
          if (subscriptionData) setSubscriptions({ status: 'ready', data: subscriptionData, error: '' });
          if (learningData) setLearningView({ status: 'ready', data: learningData, error: '' });
          setStudyPicked({});
          setEvents((previous) => ({ status: 'idle', list: previous.list, error: '' }));
          setAnalytics((previous) => ({ status: 'idle', data: previous.data, error: '' }));
          if (result && result.status === 'error') {
            setNotice('同步失败：' + (result.lastError || '未知错误'));
          } else if (Number(result && result.downloaded) > 0) {
            setNotice('已下载 ' + Number(result.downloaded) + ' 个新文件。');
          } else if (result && result.status === 'partial') {
            setNotice('同步完成；部分课程暂时无法刷新，稍后会自动重试。');
          } else {
            setNotice('同步完成，没有新文件需要下载。');
          }
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后同步。');
          } else {
            setSync((previous) => Object.assign({}, previous || {}, {
              status: 'error',
              active: false,
              message: '同步失败：' + ((failure && failure.message) || '未知错误'),
            }));
            setNotice('同步失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setSyncBusy(false);
        }
      }, []);

      const repairNow = async () => {
        if (repairBusy || syncBusy) return;
        setRepairBusy(true);
        setNotice('');
        try {
          const result = await callApi('/repair', {});
          setSync(result || null);
          const [libraryData, subscriptionData, learningData] = await Promise.all([
            callApi('/library').catch(() => null),
            callApi('/subscriptions').catch(() => null),
            callApi('/learning').catch(() => null),
          ]);
          if (libraryData && Array.isArray(libraryData.downloads)) setLibrary({ status: 'ready', list: libraryData.downloads, error: '' });
          if (subscriptionData) setSubscriptions({ status: 'ready', data: subscriptionData, error: '' });
          if (learningData) setLearningView({ status: 'ready', data: learningData, error: '' });
          setAnalytics((previous) => ({ status: 'idle', data: previous.data, error: '' }));
          setStudyPicked({});
          const cleaned = Number(result && result.removed) > 0 ? '已清理 ' + Number(result.removed) + ' 条失效文件记录。' : '';
          setNotice(cleaned + ((result && result.message) || '缺失文件检查完成。'));
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setNotice('登录状态已失效，请重新登录后再检查文件。');
          } else {
            setNotice('修复文件失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setRepairBusy(false);
        }
      };

      const saveManual = async (list) => {
        try {
          const result = await callApi('/manual-events', { events: list });
          setManualEvents(Array.isArray(result.events) ? result.events : []);
          await loadEvents();
        } catch (failure) {
          setNotice('保存失败：' + ((failure && failure.message) || '未知错误'));
        }
      };

      const saveIgnored = async (ids, eventsSnapshot) => {
        try {
          const result = await callApi('/ignored-events', { ids, events: Array.isArray(eventsSnapshot) ? eventsSnapshot : [] });
          setIgnoredIds(Array.isArray(result.ids) ? result.ids : []);
          setIgnoredEvents(Array.isArray(result.events) ? result.events : []);
          await loadEvents();
          setNotice(Array.isArray(result.ids) && result.ids.length > 0
            ? '已忽略所选 DDL，可在“设置 → 已忽略且未完成项目”中恢复。'
            : '已恢复显示全部已忽略的 DDL。');
        } catch (failure) {
          setNotice('保存忽略状态失败：' + ((failure && failure.message) || '未知错误'));
          await loadEvents();
        }
      };

      const ignoreEvent = (event) => {
        const id = String(event.id);
        if (ignoredIds.includes(id)) return;
        const snapshot = {
          id, name: event.name, timesort: event.timesort, kind: event.kind, courseId: event.courseId,
          course: event.course || '', action: event.action || '', url: event.url || '',
        };
        // Reflect the choice immediately: waiting for several round-trips made
        // the small Ignore button look unresponsive.
        setEvents((previous) => ({ ...previous, list: previous.list.filter((item) => String(item.id) !== id) }));
        setIgnoredIds(ignoredIds.concat([id]));
        setIgnoredEvents(ignoredEvents.concat([snapshot]));
        saveIgnored(ignoredIds.concat([id]), ignoredEvents.concat([snapshot]));
      };

      const addManual = async () => {
        const name = draft.name.trim();
        if (name === '' || draft.when === '') return;
        const timesort = chinaInputToSeconds(draft.when);
        if (!Number.isFinite(timesort)) {
          setNotice('日期格式不正确');
          return;
        }
        const next = manualEvents.concat([{
          id: 'manual-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          name: name,
          timesort: timesort,
          course: draft.course,
        }]);
        setDraft({ name: '', when: '', course: '' });
        await saveManual(next);
      };

      const persistPreferences = async (nextPreferences, successMessage) => {
        setSettingsBusy(true);
        setNotice('');
        try {
          const payload = Object.assign({}, PREFERENCES_DEFAULT, nextPreferences);
          const result = await callApi('/settings', { preferences: payload });
          if (result && result.preferences) setPreferences(Object.assign({}, PREFERENCES_DEFAULT, result.preferences));
          if (result && result.sync) {
            setSync(result.sync);
            lastSyncSeen.current = Number(result.sync.lastSyncAt) || lastSyncSeen.current;
          }
          setNotice(successMessage);
          return true;
        } catch (failure) {
          setNotice('保存偏好失败：' + ((failure && failure.message) || '未知错误'));
          return false;
        } finally {
          setSettingsBusy(false);
        }
      };

      const savePreferences = async () => {
        const next = Object.assign({}, PREFERENCES_DEFAULT, preferences);
        const message = '已保存设置：学期范围与学习语言已更新。自动同步会继续每日检查一次，并下载已订阅的新文件。';
        const saved = await persistPreferences(next, message);
        if (!saved) return;
        // Scope/filter preferences change what the rest of the panel shows.
        // Refresh read-only views immediately instead of making the user wonder
        // why the old term's subscriptions or library rows are still visible.
        try {
          const [courseData, subscriptionData, learningData] = await Promise.all([
            callApi('/courses'),
            callApi('/subscriptions'),
            callApi('/learning'),
          ]);
          if (courseData && Array.isArray(courseData.courses)) setCourses(courseData.courses);
          if (subscriptionData) setSubscriptions({ status: 'ready', data: subscriptionData, error: '' });
          if (learningData) setLearningView({ status: 'ready', data: learningData, error: '' });
          setMistakePicked({});
          setAnalytics((previous) => ({ status: 'idle', data: previous.data, error: '' }));
          await Promise.all([
            loadEvents(true),
            library.status === 'idle' ? Promise.resolve() : loadLibrary(),
          ]);
          if (tab === 'learning' && learningPane === 'mistakes') await loadAnalytics(false);
        } catch (failure) {
          setNotice('设置已保存，但刷新当前视图失败：' + ((failure && failure.message) || '请点刷新重试'));
        }
      };

      const loadMail = React.useCallback(async () => {
        setMail((previous) => ({ status: 'loading', data: previous.data, error: '' }));
        try {
          const data = await callApi('/mail');
          setMail({ status: 'ready', data, error: '' });
          setMailDraft(data && data.settings ? data.settings : null);
          setMailAnalysisDraft(data && data.analysis ? data.analysis : null);
        } catch (failure) {
          setMail((previous) => ({ status: 'failed', data: previous.data, error: (failure && failure.message) || '读取本机邮件摘要失败' }));
        }
      }, []);

      const saveMailSettings = async () => {
        if (!mailDraft || mailBusy) return;
        setMailBusy('settings');
        try {
          const data = await callApi('/mail/settings', { settings: mailDraft });
          setMail({ status: 'ready', data, error: '' });
          setMailDraft(data.settings || mailDraft);
          setMailAnalysisDraft(data.analysis || mailAnalysisDraft);
          setMailAiKey('');
          setMailTestResult(null);
          setNotice('邮件摘要设置已保存。' + (data.settings && data.settings.enabled
            ? '将在每天 ' + data.settings.scheduleTime + '（北京时间）读取本机 Outlook；错过的当天摘要会在下次打开时补做。'
            : '自动摘要目前关闭，仍可手动读取。'));
        } catch (failure) {
          setMail((previous) => ({ ...previous, error: (failure && failure.message) || '保存邮件设置失败' }));
        } finally {
          setMailBusy('');
        }
      };

      const testMailAi = async () => {
        if (mailBusy) return;
        setMailBusy('test');
        setMailTestResult(null);
        try {
          const result = await callApi('/mail/analysis/test', { sessionId: getDshSessionId ? getDshSessionId() : '' });
          setMailTestResult(result);
          if (result && result.ok) setNotice('DSH 当前模型测试通过：' + (result.provider ? result.provider + ' / ' : '') + (result.model || '') + '。返回值通过结构及原文证据校验。');
          else setNotice('DSH 当前模型测试失败：' + ((result && result.message) || (result && result.errorCode) || '未知原因'));
        } catch (failure) {
          setMailTestResult({ ok: false, message: (failure && failure.message) || 'AI 连接测试失败' });
        } finally { setMailBusy(''); }
      };

      const clearSavedMailAiKey = async () => {
        if (mailBusy) return;
        setMailBusy('settings');
        try {
          const data = await callApi('/mail/settings', { clearMailAiKey: true });
          setMail({ status: 'ready', data, error: '' });
          setMailAiKey('');
          setMailTestResult(null);
          setNotice('已从 DSH 凭据库清除保存的 AI API 密钥；分析设置保留，使用远程 AI 时需重新填写密钥。');
        } catch (failure) {
          setMail((previous) => ({ ...previous, error: (failure && failure.message) || '清除 AI 密钥失败' }));
        } finally { setMailBusy(''); }
      };

      const runMailNow = async () => {
        if (mailBusy) return;
        setMailBusy('run');
        setMail((previous) => ({ ...previous, status: 'loading', error: '' }));
        try {
          const result = await callApi('/mail/run', { sessionId: getDshSessionId ? getDshSessionId() : '' });
          const data = result && result.mail ? result.mail : await callApi('/mail');
          setMail({ status: 'ready', data, error: '' });
          const digest = result && result.digest ? result.digest : (data.digests && data.digests[0]);
          const messages = digest && Array.isArray(digest.messages) ? digest.messages : [];
          const translated = messages.filter((entry) => entry.summary && entry.analysis && entry.analysis.source === 'dsh').length;
          const fallback = messages.filter((entry) => entry.summary && entry.analysis && entry.analysis.source === 'local' && entry.analysis.fallback).length;
          setNotice('已生成本机 Outlook 邮件摘要，共 ' + (digest && digest.included !== undefined ? digest.included : 0) + ' 封；'
            + (result && result.engine ? '使用 DSH 模型 ' + result.engine.provider + ' / ' + result.engine.model + '，' : '')
            + translated + ' 封完成中文内容总结和要点提取' + (fallback > 0 ? '，' + fallback + ' 封因模型未完成而回退本地规则（详见本轮提示）' : '')
            + '。本地只保存短摘要和分析字段，原始正文 / HTML 字段不会写入设置文件。');
        } catch (failure) {
          setMail((previous) => ({ ...previous, status: 'failed', error: (failure && failure.message) || '读取本机 Outlook 失败' }));
          try {
            const data = await callApi('/mail');
            setMail({ status: 'failed', data, error: (failure && failure.message) || '读取本机 Outlook 失败' });
          } catch {}
        } finally {
          setMailBusy('');
        }
      };

      const runMailHistory = async () => {
        if (mailBusy) return;
        const startSeconds = chinaInputToSeconds(mailRange.start);
        const endSeconds = chinaInputToSeconds(mailRange.end);
        const rangeError = (text) => {
          setMail((previous) => ({ ...previous, error: text }));
          setNotice(text);
        };
        if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
          rangeError('请选择历史摘要的开始和结束时间。');
          return;
        }
        if (endSeconds <= startSeconds) {
          rangeError('结束时间必须晚于开始时间。');
          return;
        }
        if (endSeconds - startSeconds > 366 * 86400) {
          rangeError('历史摘要一次最多读取 366 天，请缩短时间范围。');
          return;
        }
        setMailBusy('history');
        setMail((previous) => ({ ...previous, status: 'loading', error: '' }));
        setNotice('');
        try {
          const result = await callApi('/mail/run', {
            sessionId: getDshSessionId ? getDshSessionId() : '',
            rangeStartMs: Math.trunc(startSeconds * 1000),
            rangeEndMs: Math.trunc(endSeconds * 1000),
          });
          const data = result && result.mail ? result.mail : await callApi('/mail');
          setMail({ status: 'ready', data, error: '' });
          const digest = result && result.digest ? result.digest : (data.digests && data.digests[0]);
          const messages = digest && Array.isArray(digest.messages) ? digest.messages : [];
          const translated = messages.filter((entry) => entry.summary && entry.analysis && entry.analysis.source === 'dsh').length;
          const fallback = messages.filter((entry) => entry.summary && entry.analysis && entry.analysis.source === 'local' && entry.analysis.fallback).length;
          setNotice('已生成历史摘要：' + formatFullDateTime(startSeconds) + ' 至 ' + formatFullDateTime(endSeconds) + '，共 '
            + (digest && digest.included !== undefined ? digest.included : 0) + ' 封；'
            + (result && result.engine ? '使用 DSH 模型 ' + result.engine.provider + ' / ' + result.engine.model + '，' : '')
            + translated + ' 封完成中文内容总结和要点提取' + (fallback > 0 ? '，' + fallback + ' 封已安全回退本地规则（详见摘要提示）' : '') + '。');
        } catch (failure) {
          const message = (failure && failure.message) || '生成历史摘要失败';
          setMail((previous) => ({ ...previous, status: 'failed', error: message }));
          try {
            const data = await callApi('/mail');
            setMail({ status: 'failed', data, error: message });
          } catch {}
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
          }
        } finally {
          setMailBusy('');
        }
      };

      const deleteMailDigest = async (digest) => {
        if (mailBusy) return;
        const id = digest && typeof digest.id === 'string' ? digest.id : '';
        if (!id) {
          setNotice('这份旧摘要缺少编号，无法单独删除；可以使用“清空全部摘要”。');
          return;
        }
        setMailBusy('delete:' + id);
        setNotice('');
        try {
          const result = await callApi('/mail/digest/delete', { id });
          const data = result && result.mail ? result.mail : await callApi('/mail');
          setMail({ status: 'ready', data, error: '' });
          setNotice(result && result.removed === false ? '这份摘要已经不存在。' : '已删除选中的邮件摘要。');
        } catch (failure) {
          const message = (failure && failure.message) || '删除邮件摘要失败';
          setMail((previous) => ({ ...previous, error: message }));
          setNotice('删除邮件摘要失败：' + message);
        } finally {
          setMailBusy('');
        }
      };

      const clearMailDigests = async () => {
        if (mailBusy) return;
        if (typeof window !== 'undefined' && typeof window.confirm === 'function'
          && !window.confirm('确定清空全部邮件摘要？这不会删除 Outlook 里的邮件。')) return;
        setMailBusy('clear');
        setNotice('');
        try {
          const result = await callApi('/mail/digests/clear', {});
          const data = result && result.mail ? result.mail : await callApi('/mail');
          setMail({ status: 'ready', data, error: '' });
          setNotice('已清空全部邮件摘要。');
        } catch (failure) {
          const message = (failure && failure.message) || '清空邮件摘要失败';
          setMail((previous) => ({ ...previous, error: message }));
          setNotice('清空邮件摘要失败：' + message);
        } finally {
          setMailBusy('');
        }
      };

      const toggleUploaderFilter = async (courseId, uploaderName) => {
        if (settingsBusy) return;
        const id = String(courseId);
        const name = cleanText(uploaderName);
        if (!name) return;
        const all = preferences.uploaderFilters && typeof preferences.uploaderFilters === 'object' ? preferences.uploaderFilters : {};
        const current = Array.isArray(all[id]) ? all[id] : [];
        const already = current.some((value) => String(value).toLocaleLowerCase() === name.toLocaleLowerCase());
        const next = already
          ? current.filter((value) => String(value).toLocaleLowerCase() !== name.toLocaleLowerCase())
          : current.concat([name]);
        const uploaderFilters = Object.assign({}, all);
        if (next.length > 0) uploaderFilters[id] = next;
        else delete uploaderFilters[id];
        setPreferences(Object.assign({}, preferences, { uploaderFilters }));
        await persistPreferences(Object.assign({}, preferences, { uploaderFilters }), already
          ? '已从本课程排除上传者：' + name + '。其他已选上传者仍会生效。'
          : '已选中上传者：' + name + '。只下载本课程中名称与之完全相同的上传者的文件。');
      };

      const clearUploaderFilter = async (courseId) => {
        if (settingsBusy) return;
        const id = String(courseId);
        const all = preferences.uploaderFilters && typeof preferences.uploaderFilters === 'object' ? preferences.uploaderFilters : {};
        if (!Array.isArray(all[id]) || all[id].length === 0) return;
        const uploaderFilters = Object.assign({}, all);
        delete uploaderFilters[id];
        setPreferences(Object.assign({}, preferences, { uploaderFilters }));
        await persistPreferences(Object.assign({}, preferences, { uploaderFilters }), '已清除本课程的上传者筛选，将不再按上传者排除文件。');
      };

      const exportReminders = () => {
        const nowSeconds = Math.floor(Date.now() / 1000);
        const list = events.list.filter((event) => REMINDER_KINDS.has(event.kind) && Number(event.timesort) >= nowSeconds - 60);
        if (list.length === 0) {
          setNotice('当前没有可导出的作业、测验或考试截止时间。');
          return;
        }
        try {
          saveTextFile('gtiit-ddl-reminders.ics', buildReminderIcs(list, nowSeconds), 'text/calendar;charset=utf-8');
          setNotice('已生成 ' + list.length + ' 个 DDL 的 .ics 文件，可在 Outlook 或支持 iCalendar 的日历/任务客户端中导入。');
        } catch (failure) {
          setNotice('导出失败：' + ((failure && failure.message) || '浏览器未允许下载'));
        }
      };

      const exportAnalytics = async () => {
        if (reportBusy) return;
        setReportBusy(true);
        try {
          // Always include fresh grades and feedback, not only the last screen render.
          const response = await callApi('/analytics');
          const data = response && response.analytics ? response.analytics : response;
          if (!data || !Array.isArray(data.courses)) throw new Error('Moodle 还没有返回可导出的学情数据');
          setAnalytics({ status: 'ready', data, error: '' });
          const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
          saveTextFile('gtiit-learning-report-' + today + '.csv', buildAnalyticsReportCsv(data), 'text/csv;charset=utf-8');
          setNotice('已导出学情报告（CSV）：包含课程概览、成绩项、作业状态和教师反馈，可用 Excel 打开。');
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
          } else {
            setNotice('导出学情失败：' + ((failure && failure.message) || '未知错误'));
          }
        } finally {
          setReportBusy(false);
        }
      };

      React.useEffect(() => {
        if (phase === 'ready' && events.status === 'idle') loadEvents();
      }, [phase, events.status, loadEvents]);

      React.useEffect(() => {
        if (phase !== 'ready') return undefined;
        let disposed = false;
        // The host's automatic sync runs in the background. Poll its state and,
        // once a newer run finishes, refresh the visible data without showing a
        // noisy "refreshing/synced" banner. Errors remain available in settings.
        const pollSync = async () => {
          try {
            const settings = await callApi('/settings');
            if (disposed || !settings || !settings.sync) return;
            const latest = settings.sync;
            setSync(latest);
            const stamp = Number(latest.lastSyncAt) || 0;
            if (stamp <= lastSyncSeen.current) return;
            const [courseData, libraryData, subscriptionData, learningData, analyticsData] = await Promise.all([
              callApi('/courses').catch(() => null),
              callApi('/library').catch(() => null),
              callApi('/subscriptions').catch(() => null),
              callApi('/learning').catch(() => null),
              callApi('/analytics').catch(() => null),
            ]);
            if (disposed) return;
            lastSyncSeen.current = stamp;
            if (courseData && Array.isArray(courseData.courses)) setCourses(courseData.courses);
            if (libraryData && Array.isArray(libraryData.downloads)) setLibrary({ status: 'ready', list: libraryData.downloads, error: '' });
            if (subscriptionData) setSubscriptions({ status: 'ready', data: subscriptionData, error: '' });
            if (learningData) setLearningView({ status: 'ready', data: learningData, error: '' });
            if (analyticsData) setAnalytics({ status: 'ready', data: analyticsData, error: '' });
            await loadEvents(false);
          } catch {
            // Background polling is best-effort; an offline moment must not
            // interrupt the panel or replace a useful action error with noise.
          }
        };
        const timer = setInterval(pollSync, 15000);
        return () => { disposed = true; clearInterval(timer); };
      }, [phase, loadEvents]);

      React.useEffect(() => {
        if (phase !== 'ready' || tab !== 'overview' || portal.status !== 'idle' || portalAutoTried.current) return;
        portalAutoTried.current = true;
        // Opening the overview only restores the local snapshot. Reading the
        // DSH browser session is user-triggered, never an automatic login.
        loadPortal(false);
      }, [phase, tab, portal.status, loadPortal]);

      React.useEffect(() => {
        if (phase !== 'ready' || tab !== 'learning' || learningPane !== 'mistakes' || analytics.status !== 'idle') return;
        loadAnalytics(false);
      }, [phase, tab, learningPane, analytics.status, loadAnalytics]);

      React.useEffect(() => {
        if (phase !== 'ready' || tab !== 'mail' || mail.status !== 'idle' || runtime.mailSupported === false) return;
        loadMail();
      }, [phase, tab, mail.status, loadMail, runtime.mailSupported]);

      React.useEffect(() => {
        if (tab === 'library' && library.status === 'idle') loadLibrary();
      }, [tab, library.status, loadLibrary]);

      React.useEffect(() => {
        if (tab !== 'learning') return;
        if (learningView.status === 'idle') loadLearningView();
      }, [tab, learningView.status, loadLearningView]);

      React.useEffect(() => {
        if (tab === 'subscriptions' && subscriptions.status === 'idle') loadSubscriptions();
      }, [tab, subscriptions.status, loadSubscriptions]);

      React.useEffect(() => {
        if (tab !== 'settings' || settingsDir !== '') return;
        callApi('/settings').then((data) => {
          setSettingsDir(data.downloadDir || '');
          setSettingsInput(data.downloadDir || '');
        }).catch((failure) => {
          setNotice('读取设置失败：' + ((failure && failure.message) || '未知错误'));
        });
      }, [tab, settingsDir]);

      const refreshCourses = async () => {
        setBusy(true);
        setError('');
        setNotice('');
        try {
          const data = await callApi('/courses?refresh=1');
          setCourses(Array.isArray(data.courses) ? data.courses : []);
          setContents({});
          setOpenCourse(null);
          setSelection({});
          setFileFilter('all');
          groupSeeded.current = false;
          setOpenGroup(null);
          setEvents({ status: 'idle', list: [], error: '' });
          setAnalytics({ status: 'idle', data: null, error: '' });
          setSubscriptions({ status: 'idle', data: null, error: '' });
          setLearningView({ status: 'idle', data: null, error: '' });
          setStudyPicked({});
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
          } else {
            setError((failure && failure.message) || '刷新失败');
          }
        } finally {
          setBusy(false);
        }
      };

      const submit = async (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
          const result = await callApi('/login', { username: form.username, password: form.password, remember: form.remember !== false });
          setProfile(result.profile || null);
          setForm({ username: form.username, password: '', remember: form.remember !== false });
          setNotice('');
          const data = await callApi('/courses');
          setCourses(Array.isArray(data.courses) ? data.courses : []);
          const [settings, subscriptionResult] = await Promise.all([
            callApi('/settings').catch(() => null),
            callApi('/subscriptions').catch(() => null),
          ]);
          if (settings && settings.preferences) setPreferences(Object.assign({}, PREFERENCES_DEFAULT, settings.preferences));
          if (settings && settings.sync) {
            setSync(settings.sync);
            lastSyncSeen.current = Number(settings.sync.lastSyncAt) || 0;
          }
          if (subscriptionResult) setSubscriptions({ status: 'ready', data: subscriptionResult, error: '' });
          setLearningView({ status: 'idle', data: null, error: '' });
          groupSeeded.current = false;
          setOpenGroup(null);
          catalogAutoRequested.current = false;
          setPhase('ready');
        } catch (failure) {
          setError((failure && failure.message) || '登录失败');
        } finally {
          setBusy(false);
        }
      };

      const logout = async () => {
        setBusy(true);
        try {
          await callApi('/logout', {});
        } catch (failure) {
          // A failed sign-out still clears the local view.
        }
        setBusy(false);
        setProfile(null);
        setCourses([]);
        setContents({});
        setOpenCourse(null);
        setSelection({});
        setFileFilter('all');
        setForm({ username: '', password: '', remember: true });
        setNotice('');
        setEvents({ status: 'idle', list: [], error: '' });
        setManualEvents([]);
        setIgnoredIds([]);
        setIgnoredEvents([]);
        setShowIgnored(false);
        setLastDownload(null);
        setDraft({ name: '', when: '', course: '' });
        setAnalytics({ status: 'idle', data: null, error: '' });
        setLibrary({ status: 'idle', list: [], error: '' });
        setLibraryFilter('all');
        setLibraryFormatFilter('all');
        setSync(null);
        setPreferences(PREFERENCES_DEFAULT);
        setSubscriptions({ status: 'idle', data: null, error: '' });
        setLearningView({ status: 'idle', data: null, error: '' });
        setStudyBusy('');
        setStudyPicked({});
        setPreviewBusy('');
        setPreviewUnit('');
        portalAutoTried.current = false;
        setPortal({ status: 'idle', data: null, error: '' });
        setPortalBusy(false);
        groupSeeded.current = false;
        setOpenGroup(null);
        setTab('overview');
        setPhase('login');
      };

      const loadContents = async (course) => {
        const key = String(course.id);
        setContents((previous) => Object.assign({}, previous, { [key]: { status: 'loading' } }));
        try {
          const data = await callApi('/contents', { courseId: course.id });
          const detail = {
            status: 'ready',
            sections: Array.isArray(data.sections) ? data.sections : [],
            files: Array.isArray(data.files) ? data.files : [],
          };
          setContents((previous) => Object.assign({}, previous, { [key]: detail }));
          return detail;
        } catch (failure) {
          if (failure && failure.status === 401) {
            setPhase('login');
            setProfile(null);
            setError('登录状态已失效，请重新登录');
            return null;
          }
          setContents((previous) => Object.assign({}, previous, {
            [key]: { status: 'failed', error: (failure && failure.message) || '加载失败' },
          }));
          return null;
        }
      };

      const toggleCourse = async (course) => {
        const key = String(course.id);
        if (openCourse === key) {
          setOpenCourse(null);
          return;
        }
        setOpenCourse(key);
        setFileFilter('all');
        const existing = contents[key];
        if (existing && existing.status === 'ready') return;
        await loadContents(course);
      };

      const toggleFile = (item) => {
        setSelection((previous) => {
          const next = Object.assign({}, previous);
          const key = selectionKey(item);
          if (next[key]) delete next[key];
          else next[key] = item;
          return next;
        });
      };

      const runDownload = async (items) => {
        if (!items || items.length === 0) return;
        setDownloading({ label: '正在下载 ' + items.length + ' 个文件…' });
        setNotice('');
        setLastDownload(null);
        try {
          const result = await callApi('/download', { files: items });
          const list = Array.isArray(result.results) ? result.results : [];
          const saved = list.filter((entry) => entry.ok);
          const skipped = list.filter((entry) => !entry.ok && entry.skipped);
          const failed = list.filter((entry) => !entry.ok && !entry.skipped);
          if (result.root) setDownloadDir(result.root);
          if (saved.length > 0) {
            setLastDownload({ root: result.root || '', items: saved });
            setNotice(
              '已下载 ' + saved.length + ' 个文件' +
              (skipped.length > 0 ? '；已跳过 ' + skipped.length + ' 个无需重复下载的文件' : '') +
              (failed.length > 0 ? '；' + failed.length + ' 个下载失败' : '') + '。',
            );
            setLibrary((previous) => ({ ...previous, status: 'idle' }));
          } else if (skipped.length > 0) {
            const first = skipped[0];
            setNotice('没有下载新文件：' + skipped.length + ' 个文件被跳过。' + (first.reason || ''));
          } else if (failed.length > 0) {
            setNotice('下载失败：' + (failed[0].error || '未知错误'));
          } else {
            setNotice('没有可下载的文件。');
          }
          setSelection({});
        } catch (failure) {
          setNotice('下载失败：' + ((failure && failure.message) || '未知错误'));
        } finally {
          setDownloading(null);
        }
      };

      const reveal = async (target, mode) => {
        setNotice('');
        try {
          await callApi('/reveal', { path: target, mode: mode || 'folder' });
          setNotice(mode === 'open' ? '已请求用默认程序打开文件。' : '已请求在文件管理器中打开文件夹。');
        } catch (failure) {
          setNotice('打开失败：' + ((failure && failure.message) || '未知错误'));
        }
      };

      const applyDirectory = async (directory) => {
        setSettingsBusy(true);
        setNotice('');
        try {
          const result = await callApi('/settings', { downloadDir: directory });
          const next = result.downloadDir || '';
          setSettingsDir(next);
          setSettingsInput(next);
          setDownloadDir(next);
          setLastDownload(null);
          setNotice('下载目录已更新：' + next);
        } catch (failure) {
          setNotice('保存失败：' + ((failure && failure.message) || '未知错误'));
        } finally {
          setSettingsBusy(false);
        }
      };

      const pickDirectory = async () => {
        setSettingsBusy(true);
        setNotice('');
        try {
          const result = await callApi('/pick', {});
          if (result.path) await applyDirectory(result.path);
        } catch (failure) {
          setNotice((failure && failure.message) || '选择目录失败');
        } finally {
          setSettingsBusy(false);
        }
      };

      const downloadCourse = async (course) => {
        const key = String(course.id);
        let detail = contents[key];
        if (!detail || detail.status !== 'ready') {
          setDownloading({ label: '正在读取课程文件…' });
          detail = await loadContents(course);
          setDownloading(null);
        }
        if (!detail) return;
        const items = itemsFromDetail(course, detail);
        if (items.length === 0) {
          setNotice('这门课没有可下载的文件');
          return;
        }
        await runDownload(items);
      };

      const selectedItems = Object.keys(selection).map((key) => selection[key]);

      const renderFiles = (module, moduleIndex, course) => {
        const files = Array.isArray(module.files) ? module.files : [];
        if (files.length === 0) return null;
        return h('div', { className: 'dsh-gtiit-files', key: 'files-' + moduleIndex },
          files.map((file, fileIndex) => {
            const name = cleanText(file.name) || '未命名文件';
            const category = categoryFor(file);
            return h('label', { className: 'dsh-gtiit-file', key: 'file-' + fileIndex },
              h('span', { className: 'dsh-gtiit-cat tone-' + category.tone }, category.label),
              h('span', { className: 'dsh-gtiit-file-name' }, name),
              h('span', { className: 'dsh-gtiit-file-size' }, formatLabel(formatFor(file)) + (formatSize(file.size) ? ' · ' + formatSize(file.size) : '')),
            );
          }),
        );
      };

      const renderDetail = (course, detail) => {
        if (!detail || detail.status === 'loading') return h('div', { className: 'dsh-gtiit-hint' }, '加载中…');
        if (detail.status === 'failed') return h('div', { className: 'dsh-gtiit-error' }, detail.error || '加载失败');
        const all = Array.isArray(detail.sections) ? detail.sections : [];
        // Moodle courses carry one section per teaching week, and most of them
        // stay empty; rendering those is what turns a course into a wall of text.
        const sections = all.filter((section) => Array.isArray(section.modules) && section.modules.length > 0);
        const total = itemsFromDetail(course, detail).length;
        const head = h('div', { className: 'dsh-gtiit-hint' }, '这里的课程页仅供浏览。请到“订阅”页勾选需要的资料组；到达同步时间时会自动下载已订阅资料组中的新文件和远端更新过的文件。');
        if (sections.length === 0) {
          return h('div', null, head, h('div', { className: 'dsh-gtiit-hint' }, '这门课还没有上传材料'));
        }

        const counts = Object.create(null);
        for (const file of detail.files || []) {
          const key = categoryFor(file).key;
          counts[key] = (counts[key] || 0) + 1;
        }
        const chips = [{ key: 'all', label: '全部', count: total }];
        for (const category of FILE_CATEGORIES) {
          if (counts[category.key]) chips.push({ key: category.key, label: category.label, count: counts[category.key] });
        }
        const chipBar = chips.length > 1
          ? h('div', { className: 'dsh-gtiit-cats' }, chips.map((chip) => h('button', {
              key: chip.key,
              className: 'dsh-gtiit-chip' + (fileFilter === chip.key ? ' is-active' : ''),
              type: 'button',
              onClick: () => setFileFilter(chip.key),
            }, chip.label + ' ' + chip.count)))
          : null;

        const visible = fileFilter === 'all'
          ? sections
          : sections
              .map((section) => ({
                ...section,
                modules: section.modules
                  .map((module) => ({
                    ...module,
                    files: (module.files || []).filter((file) => {
                      return categoryFor(file).key === fileFilter;
                    }),
                  }))
                  .filter((module) => module.files.length > 0),
              }))
              .filter((section) => section.modules.length > 0);

        if (visible.length === 0) {
          return h('div', null, head, chipBar, h('div', { className: 'dsh-gtiit-hint' }, '这一类没有文件'));
        }

        return h('div', null,
          head,
          chipBar,
          visible.map((section, sectionIndex) => {
            const sectionName = cleanText(section.name) || '未分组';
            return h('div', { className: 'dsh-gtiit-section', key: 'section-' + sectionIndex },
              h('div', { className: 'dsh-gtiit-section-name' }, cleanText(section.name) || '第 ' + (sectionIndex + 1) + ' 部分'),
              section.modules.map((module, moduleIndex) => {
                const tag = MODULE_LABELS[module.modname] || module.modname || '内容';
                const name = cleanText(module.name) || '未命名项目';
                return h('div', { className: 'dsh-gtiit-module', key: 'module-' + moduleIndex },
                  h('div', { className: 'dsh-gtiit-module-head' },
                    h('span', { className: 'dsh-gtiit-tag' }, tag),
                    h('span', { className: 'dsh-gtiit-module-name' }, name),
                  ),
                  renderFiles(module, moduleIndex, course),
                );
              }),
            );
          }),
        );
      };

      const renderCourse = (course) => {
        const key = String(course.id);
        const open = openCourse === key;
        return h('div', { className: 'dsh-gtiit-course', key: key },
          h('button', { className: 'dsh-gtiit-course-head', type: 'button', onClick: () => toggleCourse(course) },
            h('span', { className: 'dsh-gtiit-chevron' + (open ? ' is-open' : '') }, '▸'),
            h('span', { className: 'dsh-gtiit-course-name' }, course.fullname || course.shortname || '课程 ' + key),
          ),
          open ? h('div', { className: 'dsh-gtiit-course-body' }, renderDetail(course, contents[key])) : null,
        );
      };

      const renderGroup = (group) => {
        const open = openGroup === group.key;
        return h('div', { className: 'dsh-gtiit-group', key: group.key },
          h('button', {
            className: 'dsh-gtiit-group-head',
            type: 'button',
            onClick: () => setOpenGroup(open ? null : group.key),
          },
            h('span', { className: 'dsh-gtiit-chevron' + (open ? ' is-open' : '') }, '▸'),
            h('span', { className: 'dsh-gtiit-group-name' }, group.label),
            h('span', { className: 'dsh-gtiit-group-count' }, group.courses.length + ' 门'),
          ),
          open ? h('div', { className: 'dsh-gtiit-group-body' }, group.courses.map(renderCourse)) : null,
        );
      };

      const renderSchedule = () => {
        if ((events.status === 'idle' || events.status === 'loading') && events.list.length === 0) {
          return h('div', { className: 'dsh-gtiit-hint' }, '正在读取日程与 DDL…');
        }
        if (events.status === 'failed') {
          return h('div', null,
            h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, events.error || '读取日程与 DDL 失败'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadEvents(false) }, '重试'),
          );
        }
        const nowSeconds = Math.floor(Date.now() / 1000);
        const leadSeconds = Math.max(1, Number(preferences.reminderLeadHours) || 72) * 3600;
        const isDeadline = (event) => REMINDER_KINDS.has(event.kind);
        const hiddenIds = new Set(ignoredIds.map(String));
        const allIgnored = ignoredEvents.filter((item) => hiddenIds.has(String(item.id)));
        const webworkEntries = events.webworkEntries || [];
        const visibleEvents = events.list.filter((event) => !hiddenIds.has(String(event.id)));
        const courseNames = new Map();
        for (const item of visibleEvents.concat(allIgnored, webworkEntries)) {
          const key = scheduleCourseKey(item);
          if (!key) continue;
          const name = cleanText(item.course || '') || '未命名课程';
          if (!courseNames.has(key)) courseNames.set(key, name);
        }
        const duplicateNames = new Map();
        for (const name of courseNames.values()) duplicateNames.set(name, (duplicateNames.get(name) || 0) + 1);
        const courseOptions = Array.from(courseNames.entries())
          .map(([key, name]) => ({
            value: key,
            label: duplicateNames.get(name) > 1 && key.startsWith('c:') ? name + '（ID ' + key.slice(2) + '）' : name,
          }))
          .sort((left, right) => left.label.localeCompare(right.label, 'zh-CN') || left.value.localeCompare(right.value));
        const selectedCourseName = courseNames.get(scheduleCourse) || '';
        const inCourse = (event) => {
          if (scheduleCourse === 'all') return true;
          if (scheduleCourseKey(event) === scheduleCourse) return true;
          // Manual and legacy entries keep a course name without a course id.
          return !(Number(event && event.courseId) > 0) && selectedCourseName !== '' &&
            cleanText(event && event.course || '') === selectedCourseName;
        };
        const timeOf = (event) => Number(event.timesort) || 0;
        const isUpcoming = (event) => timeOf(event) >= nowSeconds - 60;
        const relative = (seconds) => {
          const diff = Number(seconds) - nowSeconds;
          if (diff <= 0) {
            const late = nowSeconds - Number(seconds);
            if (late < 3600) return '已截止 ' + Math.max(1, Math.ceil(late / 60)) + ' 分钟';
            if (late < 86400) return '已截止 ' + Math.ceil(late / 3600) + ' 小时';
            return '已截止 ' + Math.floor(late / 86400) + ' 天';
          }
          if (diff < 3600) return '还剩 ' + Math.max(1, Math.ceil(diff / 60)) + ' 分钟';
          if (diff < 86400) return '还剩 ' + Math.ceil(diff / 3600) + ' 小时';
          if (diff < 86400 * 7) return '还剩 ' + Math.floor(diff / 86400) + ' 天';
          return Math.ceil(diff / 86400) + ' 天后截止';
        };
        const shortDate = (seconds) => {
          const parts = dayKey(seconds).split('-');
          return Number(parts[1]) + '/' + Number(parts[2]);
        };
        const renderEvent = (event) => {
          const diff = timeOf(event) - nowSeconds;
          const deadline = isDeadline(event);
          const overdue = diff < 0;
          const tone = overdue ? 'is-overdue' : (deadline && diff <= leadSeconds ? 'is-urgent' : 'is-normal');
          return h('div', { className: 'dsh-gtiit-sched-row ' + tone, key: String(event.id) },
            h('div', { className: 'dsh-gtiit-sched-time' },
              h('span', { className: 'dsh-gtiit-sched-clock' }, formatTime(event.timesort)),
              h('span', { className: 'dsh-gtiit-sched-date' }, shortDate(event.timesort)),
            ),
            h('div', { className: 'dsh-gtiit-sched-main' },
              h('div', { className: 'dsh-gtiit-sched-meta' },
                h('span', { className: 'dsh-gtiit-sched-kind' }, EVENT_KINDS[event.kind] || '事件'),
                cleanText(event.course || '') ? h('span', null, '· ' + cleanText(event.course)) : null,
                event.venue ? h('span', null, '· ' + cleanText(event.venue)) : null,
              ),
              h('div', { className: 'dsh-gtiit-sched-title' }, jumpLink(event.url, deadlineTitle(event, '未命名事件'), null, 'sched-title')),
              deadline
                ? h('div', { className: 'dsh-gtiit-sched-countdown' }, relative(event.timesort))
                : null,
            ),
            event.kind === 'manual'
              ? h('button', { className: 'dsh-gtiit-event-del', type: 'button', title: '删除这个事件', onClick: () => saveManual(manualEvents.filter((item) => item.id !== event.id)) }, '×')
              : (deadline ? h('button', { className: 'dsh-gtiit-sched-ignore', type: 'button', title: '不再提醒这个 DDL', onClick: () => ignoreEvent(event) }, '忽略') : null),
          );
        };
        const renderGroup = (group) => {
          const expanded = Boolean(scheduleExpanded[group.key]);
          const limit = group.key === 'urgent' ? 3 : 4;
          const shown = expanded ? group.events : group.events.slice(0, limit);
          return h('div', { className: 'dsh-gtiit-sched-group', key: group.key },
            h('div', { className: 'dsh-gtiit-sched-group-head' },
              h('span', { className: 'dsh-gtiit-sched-group-title' }, group.title),
              h('span', { className: 'dsh-gtiit-sched-group-count' }, group.events.length + ' 项'),
              group.hint ? h('span', { className: 'dsh-gtiit-sched-group-hint' }, group.hint) : null,
            ),
            h('div', { className: 'dsh-gtiit-sched-group-body' }, shown.map(renderEvent)),
            group.events.length > limit
              ? h('button', { className: 'dsh-gtiit-sched-more', type: 'button', onClick: () => setScheduleExpanded(Object.assign({}, scheduleExpanded, { [group.key]: !expanded })) }, expanded ? '收起本组' : '展开本组全部（还有 ' + (group.events.length - shown.length) + ' 项）')
              : null,
          );
        };
        const upcoming = visibleEvents.filter((event) => isUpcoming(event) && inCourse(event)).sort((a, b) => timeOf(a) - timeOf(b));
        const deadlinesUpcoming = upcoming.filter(isDeadline);
        const urgent = deadlinesUpcoming.filter((event) => timeOf(event) - nowSeconds <= leadSeconds);
        const urgentIds = new Set(urgent.map((event) => String(event.id)));
        const past = visibleEvents.filter((event) => !isUpcoming(event) && inCourse(event)).sort((a, b) => timeOf(b) - timeOf(a));
        const showActive = scheduleStatus === 'upcoming' || scheduleStatus === 'all';
        const normalUpcoming = upcoming.filter((event) => scheduleStatus === 'upcoming' || scheduleStatus === 'all' ? !urgentIds.has(String(event.id)) : false);
        const dayIndex = (seconds) => Math.floor((seconds * 1000 + CHINA_OFFSET_MS) / 86400000);
        const todayIndex = dayIndex(nowSeconds);
        const buckets = [
          { key: 'today', title: '今天', test: (days) => days <= 0 },
          { key: 'tomorrow', title: '明天', test: (days) => days === 1 },
          { key: 'week', title: '七天内', test: (days) => days >= 2 && days <= 7 },
          { key: 'later', title: '之后', test: (days) => days > 7 },
        ];
        const groups = [];
        if (scheduleStatus === 'ignored') {
          groups.push({ key: 'ignored', title: '已忽略的项目', hint: '可在设置页恢复提醒', events: allIgnored.filter(inCourse).sort((a, b) => timeOf(b) - timeOf(a)) });
        } else {
          for (const bucket of buckets) {
            const items = normalUpcoming.filter((event) => bucket.test(dayIndex(timeOf(event)) - todayIndex));
            if (items.length > 0) groups.push({ key: bucket.key, title: bucket.title, events: items });
          }
          if (scheduleStatus === 'overdue' || scheduleStatus === 'all') {
            const overdueItems = past.filter((event) => scheduleStatus === 'all' ? true : true);
            if (overdueItems.length > 0) groups.push({ key: 'overdue', title: '已过期', hint: '是否完成请以 Moodle 原页为准', events: overdueItems });
          }
        }
        const filterSelect = (value, onChange, options, label) => h('label', { className: 'dsh-gtiit-sched-filter' },
          h('span', null, label),
          h('select', { className: 'dsh-gtiit-input', value: value, onChange: (event) => onChange(event.target.value) }, options.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
        );
        const urgentExpanded = Boolean(scheduleExpanded.urgent);
        const visibleUrgent = urgentExpanded ? urgent : urgent.slice(0, 3);
        const urgentBlock = showActive && urgent.length > 0
          ? h('div', { className: 'dsh-gtiit-sched-urgent' },
              h('div', { className: 'dsh-gtiit-sched-urgent-head' },
                h('div', null,
                  h('div', { className: 'dsh-gtiit-sched-urgent-title' }, '紧急 DDL · ' + leadSeconds / 3600 + ' 小时内'),
                  h('div', { className: 'dsh-gtiit-sched-urgent-sub' }, '先处理最近到期的 ' + urgent.length + ' 项'),
                ),
                h('button', { className: 'dsh-gtiit-btn dsh-gtiit-sched-sweep', type: 'button', onClick: () => setNotice('“一键扫荡”功能开发中，暂未开放。') }, '一键扫荡'),
              ),
              h('div', { className: 'dsh-gtiit-sched-urgent-list' },
                visibleUrgent.map((event) => h('div', { className: 'dsh-gtiit-sched-urgent-item', key: 'urgent-' + event.id },
                  h('span', { className: 'dsh-gtiit-sched-urgent-count' }, relative(event.timesort)),
                  jumpLink(event.url, deadlineTitle(event, '未命名 DDL'), null, 'urgent-title'),
                  h('span', { className: 'dsh-gtiit-sched-urgent-date' }, shortDate(event.timesort) + ' ' + formatTime(event.timesort)),
                  h('button', {
                    className: 'dsh-gtiit-sched-ignore',
                    type: 'button',
                    title: '不再提醒这个紧急 DDL',
                    'aria-label': '忽略紧急 DDL：' + (cleanText(event.name || '') || '未命名 DDL'),
                    onClick: () => ignoreEvent(event),
                  }, '忽略'),
                )),
                urgent.length > 3
                  ? h('button', {
                      className: 'dsh-gtiit-sched-more',
                      type: 'button',
                      onClick: () => setScheduleExpanded(Object.assign({}, scheduleExpanded, { urgent: !urgentExpanded })),
                    }, urgentExpanded ? '收起紧急 DDL' : '展开其余 ' + (urgent.length - 3) + ' 项紧急 DDL')
                  : null,
              ),
            )
          : null;
        const totalShown = urgent.length + groups.reduce((total, group) => total + group.events.length, 0);
        return h('div', { className: 'dsh-gtiit-schedule' },
          h('div', { className: 'dsh-gtiit-sched-top' },
            h('div', null,
              h('div', { className: 'dsh-gtiit-sched-heading' }, '日程与 DDL'),
              h('div', { className: 'dsh-gtiit-hint' }, '中国时间（UTC+8）· 点击标题打开 Moodle 原页'),
            ),
            h('div', { className: 'dsh-gtiit-sched-actions' },
              events.fetchedAt ? h('span', { className: 'dsh-gtiit-sub' }, '更新于 ' + formatClock(events.fetchedAt)) : null,
              h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadEvents(true), disabled: events.status === 'loading' }, events.status === 'loading' ? '刷新中…' : '刷新'),
              h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: exportReminders, disabled: deadlinesUpcoming.length === 0 }, '导出 .ics'),
            ),
          ),
          ww.task && owner === ww.owner ? h('div', { className: 'dsh-gtiit-hint', role: 'status' }, ww.task.message) : null,
          events.calendarIncomplete ? h('div', { className: 'dsh-gtiit-hint', role: 'status' },
            '课程日历或部分课程接口未完整返回，WeBWorK 截止时间可能不全。可刷新重试，或到课程页核对。') : null,
          events.entriesIncomplete ? h('div', { className: 'dsh-gtiit-hint', role: 'status' },
            '部分课程的 WeBWorK 活动入口暂时无法读取，入口列表可能不全。') : null,
          h('div', { className: 'dsh-gtiit-sched-filters' },
            filterSelect(scheduleCourse, (value) => { setScheduleCourse(value); setScheduleExpanded({}); }, [{ value: 'all', label: '全部课程' }].concat(courseOptions), '课程'),
            filterSelect(scheduleStatus, (value) => { setScheduleStatus(value); setScheduleExpanded({}); }, [
              { value: 'upcoming', label: '待截止 / 待参加' },
              { value: 'overdue', label: '已过期' },
              { value: 'all', label: '全部（不含已忽略）' },
              { value: 'ignored', label: '已忽略' },
            ], '状态'),
          ),
          urgentBlock,
          groups.length === 0
            ? h('div', { className: 'dsh-gtiit-sched-empty' }, scheduleStatus === 'ignored' ? '没有已忽略的项目。' : scheduleStatus === 'overdue' ? '最近 14 天没有已过期的项目。' : '当前筛选下没有日程或 DDL。')
            : groups.map(renderGroup),
          h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '10px' } }, '作业、测验、考试以截止时间为准；课程安排显示为普通日程。每项 DDL 都可单独忽略，恢复入口在“设置”。'),
          h('details', { className: 'dsh-gtiit-details', style: { marginTop: '14px' } },
            h('summary', null, '添加自己的日程'),
            h('div', { className: 'dsh-gtiit-addevent', style: { marginTop: '8px' } },
              h('input', { className: 'dsh-gtiit-input', type: 'text', placeholder: '事件名称，如 数学期中', value: draft.name, onChange: (event) => setDraft(Object.assign({}, draft, { name: event.target.value })) }),
              h('input', { className: 'dsh-gtiit-input', type: 'datetime-local', title: '按中国标准时间（UTC+8）填写', 'aria-label': '事件时间（中国标准时间 UTC+8）', value: draft.when, onChange: (event) => setDraft(Object.assign({}, draft, { when: event.target.value })) }),
              h('select', { className: 'dsh-gtiit-input', value: draft.course, onChange: (event) => setDraft(Object.assign({}, draft, { course: event.target.value })) },
                h('option', { value: '' }, '不关联课程'),
                courses.map((course) => h('option', { key: course.id, value: course.fullname }, course.fullname)),
              ),
              h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-primary', type: 'button', onClick: addManual, disabled: draft.name.trim() === '' || draft.when === '' }, '添加'),
            ),
            h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '6px' } }, '手动添加的时间按中国标准时间（UTC+8）理解。'),
          ),
        );
      };

      const renderLegacySchedule = () => {
        if ((events.status === 'idle' || events.status === 'loading') && events.list.length === 0) {
          return h('div', { className: 'dsh-gtiit-hint' }, '正在读取日程与 DDL…');
        }
        if (events.status === 'failed') {
          return h('div', null,
            h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, events.error || '读取日程与 DDL 失败'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadEvents(false) }, '重试'),
          );
        }
        const nowSeconds = Math.floor(Date.now() / 1000);
        const leadSeconds = Math.max(1, Number(preferences.reminderLeadHours) || 72) * 3600;
        const isDeadline = (event) => REMINDER_KINDS.has(event.kind);
        const hiddenIds = new Set(ignoredIds.map(String));
        const visible = events.list.filter((event) =>
          Number(event.timesort) >= nowSeconds - EVENT_HISTORY_SECONDS && !hiddenIds.has(String(event.id)));
        const pastEvents = visible.filter((event) => Number(event.timesort) < nowSeconds - 60)
          .slice().sort((left, right) => Number(right.timesort) - Number(left.timesort));
        const upcoming = visible.filter((event) => Number(event.timesort) >= nowSeconds - 60)
          .slice().sort((left, right) => Number(left.timesort) - Number(right.timesort));
        const deadlines = upcoming.filter(isDeadline);
        const urgent = deadlines.filter((event) => Number(event.timesort) - nowSeconds <= leadSeconds);
        const overdueDeadlines = pastEvents.filter(isDeadline);
        const activeIgnored = ignoredEvents.filter((item) => hiddenIds.has(String(item.id)));
        const relative = (seconds) => {
          const diff = Number(seconds) - nowSeconds;
          if (diff <= 0) {
            const late = nowSeconds - Number(seconds);
            if (late < 3600) return '已截止 ' + Math.max(1, Math.ceil(late / 60)) + ' 分钟';
            if (late < 86400) return '已截止 ' + Math.max(1, Math.ceil(late / 3600)) + ' 小时';
            return '已截止 ' + Math.floor(late / 86400) + ' 天';
          }
          if (diff < 3600) return Math.max(1, Math.ceil(diff / 60)) + ' 分钟后截止';
          if (diff < 86400) return Math.round(diff / 3600) + ' 小时后截止';
          return Math.floor(diff / 86400) + ' 天后截止';
        };
        const renderEvent = (event, index, overdue) => {
          const diff = Number(event.timesort) - nowSeconds;
          const deadline = isDeadline(event);
          return h('div', { className: 'dsh-gtiit-event', key: String(event.id) + '-' + index },
            h('span', { className: 'dsh-gtiit-event-time' }, formatTime(event.timesort)),
            h('div', { className: 'dsh-gtiit-event-body' },
              h('div', { className: 'dsh-gtiit-event-name' },
                h('span', { className: 'dsh-gtiit-event-kind' }, (EVENT_KINDS[event.kind] || '事件') + ' · '),
                jumpLink(event.url, deadlineTitle(event, '未命名事件'), null, 'event-name'),
                deadline
                  ? h('span', { className: 'dsh-gtiit-pill ' + (overdue || diff < 0 ? 'high' : diff <= leadSeconds ? 'medium' : '') }, relative(event.timesort))
                  : null,
              ),
              event.course ? h('div', { className: 'dsh-gtiit-event-meta' }, cleanText(event.course)) : null,
              event.venue ? h('div', { className: 'dsh-gtiit-event-meta' }, cleanText(event.venue)) : null,
            ),
            event.kind === 'manual'
              ? h('button', {
                  className: 'dsh-gtiit-event-del',
                  type: 'button',
                  title: '删除这个事件',
                  onClick: () => saveManual(manualEvents.filter((item) => item.id !== event.id)),
                }, '×')
              : h('button', {
                  className: 'dsh-gtiit-event-ignore',
                  type: 'button',
                  title: '不再显示这个事件',
                  onClick: () => ignoreEvent(event),
                }, '忽略'),
          );
        };
        const days = [];
        let current = null;
        for (const event of upcoming) {
          const key = dayKey(event.timesort);
          if (current === null || current.key !== key) {
            current = { key, events: [] };
            days.push(current);
          }
          current.events.push(event);
        }
        return h('div', null,
          h('div', { className: 'dsh-gtiit-toolbar' },
            h('span', { className: 'dsh-gtiit-sub' }, '日程与 DDL · 中国时间（UTC+8）'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            events.fetchedAt ? h('span', { className: 'dsh-gtiit-sub' }, '数据截至 ' + formatClock(events.fetchedAt)) : null,
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadEvents(true), disabled: events.status === 'loading' }, events.status === 'loading' ? '刷新中…' : '刷新'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: exportReminders, disabled: deadlines.length === 0 }, '导出 .ics'),
          ),
          h('div', { className: 'dsh-gtiit-hint', style: { marginBottom: '10px' } },
            '作业、测验、考试截止时间和课程事件按中国时间统一显示。点名称会打开 Moodle 原页；不感兴趣的 DDL 可点“忽略”，之后能在下方“已忽略的日程”中恢复。'),
          pastEvents.length > 0
            ? h('details', { className: 'dsh-gtiit-details' },
                h('summary', null, '最近 14 天已过期的项目（' + pastEvents.length + ' 项，其中 DDL ' + overdueDeadlines.length + ' 项）'),
                h('div', { className: 'dsh-gtiit-hint', style: { margin: '6px 0' } }, '这里只显示时间已经过去的记录，不等同于“缺交”。是否提交、是否计分，请打开对应 Moodle 原页确认。'),
                h('div', { className: 'dsh-gtiit-list' }, pastEvents.map((event, index) => renderEvent(event, index, true))),
              )
            : null,
          h('div', { className: 'dsh-gtiit-setting-label', style: { marginTop: '12px' } }, '接下来的日程与 DDL'),
          days.length === 0
            ? h('div', { className: 'dsh-gtiit-empty' }, '未来两个月没有日程或 DDL')
            : days.map((day) => h('div', { className: 'dsh-gtiit-day', key: day.key },
                h('div', { className: 'dsh-gtiit-day-head' }, formatDayLabel(day.key)),
                day.events.map((event, index) => renderEvent(event, index, false)),
              )),
          h('details', { className: 'dsh-gtiit-details', style: { marginTop: '14px' } },
            h('summary', null, '添加自己的日程'),
            h('div', { className: 'dsh-gtiit-addevent', style: { marginTop: '8px' } },
              h('input', {
                className: 'dsh-gtiit-input',
                type: 'text',
                placeholder: '事件名称，如 数学期中',
                value: draft.name,
                onChange: (event) => setDraft(Object.assign({}, draft, { name: event.target.value })),
              }),
              h('input', {
                className: 'dsh-gtiit-input',
                type: 'datetime-local',
                title: '按中国标准时间（UTC+8）填写',
                'aria-label': '事件时间（中国标准时间 UTC+8）',
                value: draft.when,
                onChange: (event) => setDraft(Object.assign({}, draft, { when: event.target.value })),
              }),
              h('select', {
                className: 'dsh-gtiit-input',
                value: draft.course,
                onChange: (event) => setDraft(Object.assign({}, draft, { course: event.target.value })),
              },
                h('option', { value: '' }, '不关联课程'),
                courses.map((course) => h('option', { key: course.id, value: course.fullname }, course.fullname)),
              ),
              h('button', {
                className: 'dsh-gtiit-btn dsh-gtiit-btn-primary',
                type: 'button',
                onClick: addManual,
                disabled: draft.name.trim() === '' || draft.when === '',
              }, '添加'),
            ),
            h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '6px' } }, '手动添加的时间按中国标准时间（UTC+8）理解。'),
          ),
          activeIgnored.length > 0
            ? h('div', { className: 'dsh-gtiit-setting', style: { marginTop: '14px' } },
                h('div', { className: 'dsh-gtiit-row' },
                  h('span', { className: 'dsh-gtiit-setting-label', style: { margin: 0 } }, '已忽略的日程（' + activeIgnored.length + '）'),
                  h('div', { className: 'dsh-gtiit-spacer' }),
                  h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', onClick: () => setShowIgnored(!showIgnored) }, showIgnored ? '收起' : '查看与恢复'),
                ),
                showIgnored
                  ? h('div', { className: 'dsh-gtiit-list', style: { marginTop: '8px' } },
                      activeIgnored.map((item) => h('div', { className: 'dsh-gtiit-row', key: 'ignored-' + item.id, style: { padding: '4px 0', gap: '8px' } },
                        h('span', { className: 'dsh-gtiit-event-kind' }, (EVENT_KINDS[item.kind] || '事件') + ' · '),
                        jumpLink(item.url, deadlineTitle(item, '未命名事件'), null, 'ignored-event-name'),
                        h('span', { className: 'dsh-gtiit-muted' }, item.course || ''),
                        h('div', { className: 'dsh-gtiit-spacer' }),
                        h('button', {
                          className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
                          type: 'button',
                          onClick: () => saveIgnored(ignoredIds.filter((id) => String(id) !== String(item.id)), activeIgnored.filter((entry) => String(entry.id) !== String(item.id))),
                        }, '恢复'),
                      )),
                    )
                  : null,
              )
            : null,
        );
      };

      const renderDashboard = () => {
        const nowSeconds = Math.floor(Date.now() / 1000);
        const envelope = portal.data && typeof portal.data === 'object' ? portal.data : null;
        const connected = Boolean(envelope && envelope.connected === true);
        const payload = envelope && envelope.data && typeof envelope.data === 'object' ? envelope.data : null;
        // Compatibility with a live response from an older host until DSH restarts.
        const data = payload || (connected && envelope && typeof envelope.profile === 'object' ? envelope : null);
        const hasData = Boolean(data && (
          (data.profile && typeof data.profile === 'object')
          || (data.attendance && typeof data.attendance === 'object')
          || (Array.isArray(data.enrollments) && data.enrollments.length > 0)
          || typeof data.fetchedAt === 'string'
        ));
        const showingStale = !connected && hasData;
        const loading = portal.status === 'loading';
        const portalError = portal.error || (envelope && envelope.error) || '';
        const fetchedMs = hasData && data.fetchedAt ? Date.parse(data.fetchedAt) : 0;
        const fetchedValid = Number.isFinite(fetchedMs) && fetchedMs > 0;
        const fetchedFullLabel = fetchedValid ? formatFullDateTime(Math.floor(fetchedMs / 1000)) : '';
        const fetchedLabel = Number.isFinite(fetchedMs) && fetchedMs > 0 ? formatClock(fetchedMs) : '';
        const term = hasData && data.term ? data.term : null;
        const termLabel = term ? String(term.name || term.code || '') : '';
        const profile = hasData && data.profile && typeof data.profile === 'object' ? data.profile : null;

        const issueList = connected
          ? Array.from(new Set([
              portal.error,
              data.profileError,
              data.enrollmentsError,
              data.attendanceError,
              data.termError,
              data.error,
            ].filter(Boolean).map(String)))
          : [];
        const issueBanner = issueList.length > 0
          ? h('div', { className: 'dsh-gtiit-dash-error' }, '部分门户数据暂未更新：' + issueList.join('；'))
          : null;

        const portalBadgeLabel = connected
          ? '门户已连接'
          : (!hasData && loading ? '正在读取门户…' : '门户未连接');
        const dashboardHead = h('div', { className: 'dsh-gtiit-dash-head' },
          h('div', null,
            h('div', { className: 'dsh-gtiit-dash-title' }, '学情总览'),
            h('div', { className: 'dsh-gtiit-dash-sub' },
              portalGreeting() + '，' + ((profile && (profile.displayName || profile.name)) || '同学') +
              (termLabel ? ' · ' + termLabel : '') + ' · 时间均为中国时间 (UTC+8)'),
          ),
          h('div', { className: 'dsh-gtiit-dash-actions' },
            h('span', { className: 'dsh-gtiit-dash-tag' + (connected ? ' is-good' : '') }, portalBadgeLabel),
            connected && fetchedLabel ? h('span', { className: 'dsh-gtiit-dash-card-note' }, '数据更新 ' + fetchedLabel) : null,
            showingStale && fetchedFullLabel ? h('span', { className: 'dsh-gtiit-dash-card-note' }, '上次同步 ' + fetchedFullLabel) : null,
            connected ? h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
              type: 'button',
              disabled: portalBusy,
              onClick: refreshOverview,
            }, portalBusy ? '刷新中…' : '刷新') : null,
            connected ? h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
              type: 'button',
              disabled: portalBusy,
              onClick: disconnectPortal,
            }, '断开门户') : null,
            !connected ? h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-sm dsh-gtiit-btn-primary',
              type: 'button',
              disabled: portalBusy,
              onClick: openPortalForLogin,
            }, '连接门户') : null,
          ),
        );

        if (!connected && !showingStale) {
          return h('div', { className: 'dsh-gtiit-dash' },
            dashboardHead,
            h('div', { className: 'dsh-gtiit-dash-connect' },
              h('div', { className: 'dsh-gtiit-dash-connect-title' }, '连接 GTIIT 学生门户'),
              h('p', null, '点击右上角或下方的「连接门户」，学生门户会显示在 GTIIT 面板右侧。请在右侧内置浏览器完成登录，再点「读取最新门户数据」。'),
              h('p', null, '插件只从已登录的学生门户页面读取只读接口登录态，再调用学校门户官方的 profile、enrollments 与 attendance 只读接口，汇总 Overall GPA、Success Rate、累计学分、同届排名和出勤记录。'),
              h('p', null, '插件不读取你的微软密码或验证码，不读取或导出浏览器 Cookie，不保存登录令牌到磁盘或日志。登录令牌只在本机插件内存中使用；DSH 内置浏览器的 Cookie 也不会跨应用重启保留，重开后需要重新登录学生门户。'),
              portalOpenNotice ? h('div', { className: 'dsh-gtiit-dash-card-note', role: 'status' }, portalOpenNotice) : null,
              h('p', null, '未连接时，GTIIT 的 Moodle 课程、文件和 DDL 仍可照常使用；学生门户是独立系统。'),
              portalError ? h('div', { className: 'dsh-gtiit-dash-error' }, portalError) : null,
              h('div', { className: 'dsh-gtiit-dash-actions' },
                h('button', {
                  className: 'dsh-gtiit-btn dsh-gtiit-btn-primary',
                  type: 'button',
                  onClick: openPortalForLogin,
                }, '连接门户'),
                h('button', {
                  className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
                  type: 'button',
                  disabled: portalBusy || loading,
                  onClick: importPortalSession,
                }, portalBusy ? '正在读取门户登录态…' : '读取最新门户数据'),
                loading ? h('span', { className: 'dsh-gtiit-dash-card-note' }, '正在读取学生门户缓存…') : null,
              ),
            ),
          );
        }

        const offlineNotice = showingStale
          ? h('div', { className: 'dsh-gtiit-dash-offline', role: 'status' },
              h('div', { className: 'dsh-gtiit-dash-offline-title' }, '当前显示上次同步的数据，可能不是最新。'),
              h('div', { className: 'dsh-gtiit-dash-card-note' },
                (fetchedFullLabel ? '上次成功同步：' + fetchedFullLabel + '。' : '')
                + '门户目前未连接。点击右上角「连接门户」在 GTIIT 面板右侧重新登录，再读取最新门户数据。'),
              portalOpenNotice ? h('div', { className: 'dsh-gtiit-dash-card-note', role: 'status' }, portalOpenNotice) : null,
              portalError ? h('div', { className: 'dsh-gtiit-dash-error' }, portalError) : null,
              h('div', { className: 'dsh-gtiit-dash-actions', style: { marginTop: '8px' } },
                h('button', {
                  className: 'dsh-gtiit-btn dsh-gtiit-btn-primary dsh-gtiit-btn-sm',
                  type: 'button',
                  disabled: portalBusy || loading,
                  onClick: importPortalSession,
                }, portalBusy ? '正在读取门户登录态…' : '读取最新门户数据'),
              ),
            )
          : null;

        const rankRaw = profile ? profile.rank : null;
        const rankText = rankRaw === null || rankRaw === undefined || rankRaw === '' ? '—' : '#' + String(rankRaw);
        const creditsText = profile
          ? formatPortalNumber(profile.accumulatedCreditPoints, 1).replace(/\.0$/, '')
          : '—';
        const metricCards = [
          { label: 'Overall GPA', value: profile ? formatPortalNumber(profile.gpa, 2) : '—' },
          { label: 'Success Rate', value: profile ? formatPortalRate(profile.successRate) : '—' },
          { label: '累计已获学分', value: creditsText },
          { label: 'Cohort Rank', value: rankText },
        ].map((metric) => h('div', { className: 'dsh-gtiit-dash-metric', key: metric.label },
          h('div', { className: 'dsh-gtiit-dash-metric-label' }, metric.label),
          h('div', { className: 'dsh-gtiit-dash-metric-value' }, metric.value),
        ));

        const attendance = data.attendance && typeof data.attendance === 'object' ? data.attendance : null;
        const attendanceCourses = attendance && Array.isArray(attendance.courses) ? attendance.courses : [];
        const attendanceRateRaw = attendance && attendance.rate !== null && attendance.rate !== undefined
          ? Number(attendance.rate)
          : NaN;
        const attendanceRate = Number.isFinite(attendanceRateRaw) ? attendanceRateRaw : null;
        const attendanceWidth = attendanceRate === null ? 0 : Math.max(0, Math.min(100, attendanceRate));
        const actualAttendance = attendance && attendance.actual !== null && attendance.actual !== undefined
          ? attendance.actual
          : attendance && attendance.present;
        const requiredAttendance = attendance && attendance.required !== null && attendance.required !== undefined
          ? attendance.required
          : attendance && attendance.total;
        const missedAttendance = attendance && attendance.absences !== null && attendance.absences !== undefined
          ? attendance.absences
          : attendance && attendance.missed;
        const attendanceToneClass = overallAttendanceTone(
          { rate: attendanceRate },
          attendanceCourses,
        );
        const attendanceMeta = attendance && Number(attendance.weeksExpected) > 0
          ? (showingStale ? '上次同步时统计了截至当日已开始的周次，' : '仅统计截至今天已开始的周次，')
            + '按已读取的 ' + Number(attendance.weeksRead || 0) + ' / ' + Number(attendance.weeksExpected) + ' 周记录加权（不含未来周）'
          : '';
        let attendanceContent = null;
        if (attendanceRate !== null) {
          attendanceContent = h('div', null,
            h('div', { className: 'dsh-gtiit-dash-kpis' },
              h('div', { className: 'dsh-gtiit-dash-big dsh-gtiit-attendance-big is-' + attendanceToneClass }, formatPortalPercent(attendanceRate, 1)),
              h('div', { className: 'dsh-gtiit-dash-stat' }, '实际出勤 ', h('b', null, String(actualAttendance ?? '—')), ' 次'),
              h('div', { className: 'dsh-gtiit-dash-stat' }, '应出勤 ', h('b', null, String(requiredAttendance ?? '—')), ' 次'),
              h('div', { className: 'dsh-gtiit-dash-stat' }, '缺勤 ', h('b', null, String(missedAttendance ?? '—')), ' 次'),
            ),
            h('div', { className: 'dsh-gtiit-dash-progress' },
              h('span', { style: { width: attendanceWidth + '%' } }),
            ),
            attendanceCourses.length > 0 ? h('details', { className: 'dsh-gtiit-dash-details', open: true },
              h('summary', null, '查看各课程出勤（' + attendanceCourses.length + ' 门）'),
              attendanceCourses.map((lesson, index) => h('div', { className: 'dsh-gtiit-dash-row dsh-gtiit-attendance-row is-' + attendanceTone(lesson.rate), key: 'dash-attendance-' + index },
                h('div', { className: 'dsh-gtiit-dash-row-main' },
                  h('div', { className: 'dsh-gtiit-dash-row-name' }, String(lesson.courseName || lesson.name || lesson.courseCode || '课程')),
                  h('div', { className: 'dsh-gtiit-dash-row-meta' },
                    (lesson.actual ?? lesson.present ?? '—') + ' / ' + (lesson.required ?? lesson.total ?? '—') + ' 次 · 缺勤 ' + (lesson.absences ?? lesson.missed ?? '—') + ' 次'),
                ),
                h('div', { className: 'dsh-gtiit-dash-row-side' }, h('b', { className: 'dsh-gtiit-attend-rate is-' + attendanceTone(lesson.rate) }, formatPortalPercent(lesson.rate, 1))),
              )),
            ) : null,
            h('div', { className: 'dsh-gtiit-dash-card-note', style: { marginTop: '4px' } },
              (attendanceMeta ? attendanceMeta + '。' : '') + '按门户各周记录的到课次数计算；最终以学校认定为准。'),
          );
        } else {
          attendanceContent = h('div', { className: 'dsh-gtiit-dash-empty' },
            data.attendanceError ? '出勤记录暂时无法读取，请稍后刷新。' : '当前学期没有可计算的应出勤记录。');
        }
        const attendanceCard = h('div', { className: 'dsh-gtiit-dash-card dsh-gtiit-attendance-card is-' + attendanceToneClass },
          h('div', { className: 'dsh-gtiit-dash-card-head' },
            h('div', { className: 'dsh-gtiit-dash-card-title' }, '本学期出勤'),
            h('div', { className: 'dsh-gtiit-dash-card-note' }, termLabel || '当前学期'),
          ),
          attendanceContent,
        );
        const overviewSelectedUnits = (subscriptions.data && Array.isArray(subscriptions.data.units) ? subscriptions.data.units : []).filter((unit) => unit && unit.selected === true);
        const subscriptionSummaryCard = h('div', { className: 'dsh-gtiit-setting', style: { marginTop: '14px' } },
          h('div', { className: 'dsh-gtiit-row' },
            h('div', { className: 'dsh-gtiit-setting-label' }, '已订阅项目简览（' + overviewSelectedUnits.length + ' 项）'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', onClick: () => setTab('subscriptions') }, '管理订阅'),
          ),
          overviewSelectedUnits.length === 0
            ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '8px' } }, '还没有订阅项目。可以到「订阅」勾选想自动下载和学习的资料组。')
            : h('div', { className: 'dsh-gtiit-row', style: { gap: '8px 16px', marginTop: '8px', alignItems: 'flex-start' } },
                overviewSelectedUnits.map((unit, index) => h('div', { key: 'overview-sub-' + String(unit.id || index), style: { flex: '1 1 240px', minWidth: 0, fontSize: '12px', lineHeight: 1.55 } },
                  h('span', { className: 'dsh-gtiit-pill', style: { marginRight: '6px' } }, unit.kind === 'quiz-review' ? 'Review 文件' : unit.kind === 'assignment' ? '作业' : unit.kind === 'folder' ? '文件组' : '资料'),
                  h('span', null, cleanText(unit.title) || '未命名资料'),
                  cleanText(unit.courseName) ? h('div', { className: 'dsh-gtiit-muted' }, cleanText(unit.courseName)) : null,
                )),
              ),
        );

        const reminderLeadSeconds = Math.max(1, Number(preferences.reminderLeadHours) || 72) * 3600;
        const allUpcoming = (Array.isArray(events.list) ? events.list : [])
          .filter((event) => event && Number.isFinite(Number(event.timesort)) && Number(event.timesort) >= nowSeconds)
          .slice().sort((a, b) => Number(a.timesort) - Number(b.timesort));
        let deadlineContent = null;
        if (events.error) {
          deadlineContent = h('div', null,
            h('div', { className: 'dsh-gtiit-dash-error' }, events.error),
            h('div', { className: 'dsh-gtiit-dash-actions', style: { marginTop: '8px' } },
              h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', onClick: () => loadEvents(true) }, '重试日程'),
            ),
          );
        } else if ((events.status === 'loading' || events.status === 'idle') && allUpcoming.length === 0) {
          deadlineContent = h('div', { className: 'dsh-gtiit-dash-empty' }, '正在读取 Moodle 日程与作业 DDL…');
        } else if (allUpcoming.length === 0) {
          deadlineContent = h('div', { className: 'dsh-gtiit-dash-empty' }, '当前没有未来截止日期。没有公开截止时间的事项不会显示在这里。');
        } else {
          deadlineContent = h('div', null,
            allUpcoming.slice(0, 5).map((event) => {
              const due = Number(event.timesort);
              const urgent = due - nowSeconds <= reminderLeadSeconds;
              const eventTitle = String(event.name || '未命名事项');
              return h('div', { className: 'dsh-gtiit-dash-row', key: 'dash-ddl-' + String(event.id) },
                h('div', { className: 'dsh-gtiit-dash-row-main' },
                  event.url
                    ? h('button', {
                        type: 'button',
                        className: 'dsh-gtiit-dash-row-name dsh-gtiit-dash-linkbtn',
                        onClick: () => openInlineBrowser(event.url, 'Moodle 页面'),
                      }, eventTitle)
                    : h('span', { className: 'dsh-gtiit-dash-row-name' }, eventTitle),
                  h('div', { className: 'dsh-gtiit-dash-row-meta' },
                    [event.course, formatDeadlineCountdown(due), urgent ? '即将到期' : ''].filter(Boolean).join(' · ')),
                ),
                h('div', { className: 'dsh-gtiit-dash-row-side' }, formatClock(due * 1000)),
              );
            }),
            allUpcoming.length > 5
              ? h('div', { className: 'dsh-gtiit-dash-card-note', style: { marginTop: '8px' } }, '还有 ' + (allUpcoming.length - 5) + ' 项未来日程，可在“日程”里查看全部。')
              : null,
          );
        }
        const deadlineCard = h('div', { className: 'dsh-gtiit-dash-card' },
          h('div', { className: 'dsh-gtiit-dash-card-head' },
            h('div', { className: 'dsh-gtiit-dash-card-title' }, '即将到来的 DDL'),
            h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', onClick: () => setTab('schedule') }, '查看全部日程'),
          ),
          deadlineContent,
        );

        return h('div', { className: 'dsh-gtiit-dash' },
          dashboardHead,
          offlineNotice,
          issueBanner,
          h('div', { className: 'dsh-gtiit-dash-grid' }, metricCards),
          h('div', { className: 'dsh-gtiit-dash-grid-2' }, attendanceCard, deadlineCard),
          subscriptionSummaryCard,
          h('div', { className: 'dsh-gtiit-dash-footer' },
            '官方 GPA、Success Rate、累计学分、同届排名和出勤记录来自学生门户；DDL 来自 Moodle。插件不把门户数据写回学校系统；如口径与学院/教务处通知不同，以学校正式通知为准。'),
        );
      };

      const renderAnalytics = () => {
        if ((analytics.status === 'idle' || analytics.status === 'loading') && !analytics.data) {
          return h('div', { className: 'dsh-gtiit-hint' }, '正在读取成绩、提交状态和测验…首次分析可能需要几秒钟。');
        }
        if (analytics.status === 'failed' && !analytics.data) {
          return h('div', null,
            h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, analytics.error || '读取学情分析失败'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadAnalytics(true) }, '重试'),
          );
        }
        const data = analytics.data;
        if (!data) return h('div', { className: 'dsh-gtiit-hint' }, '暂无学情数据。');
        const summary = data.summary || {};
        const stats = [
          { label: '已公布项目平均得分率', value: summary.average === null || summary.average === undefined ? '—' : formatScore(summary.average) + '%' },
          { label: '已公布评分项', value: summary.gradedCount || 0 },
          { label: '尚未公布成绩', value: summary.pendingCount || 0 },
          { label: '高风险缺口', value: summary.highCount || 0 },
          { label: '缺交 / 逾期作业', value: summary.missingCount || 0 },
          { label: '有数据的课程', value: summary.coursesWithData || 0 },
        ];
        const diagnostics = data.diagnostics || {};
        const mistakes = Array.isArray(data.mistakes) ? data.mistakes : [];
        const languageLabel = LANGUAGE_OPTIONS.find((item) => item.value === preferences.mistakeLanguage) || LANGUAGE_OPTIONS[0];
        const diagnosticGroups = [
          ['成绩接口不可用', diagnostics.gradesUnavailable],
          ['作业接口不可用', diagnostics.assignmentsUnavailable],
          ['测验接口不可用', diagnostics.quizzesUnavailable],
        ];
        return h('div', null,
          h('div', { className: 'dsh-gtiit-toolbar' },
            h('span', { className: 'dsh-gtiit-sub' }, '学情分析' + (data.termLabel ? ' · ' + data.termLabel : '') + ' · 中国时间'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            data.generatedAt ? h('span', { className: 'dsh-gtiit-sub' }, '分析于 ' + formatClock(data.generatedAt * 1000)) : null,
            h('button', {
              className: 'dsh-gtiit-btn',
              type: 'button',
              onClick: () => loadAnalytics(true),
              disabled: analytics.status === 'loading',
            }, analytics.status === 'loading' ? '分析中…' : '重新分析'),
            h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-primary',
              type: 'button',
              onClick: () => startAnalyticsStudy('dsh'),
              disabled: vibeBusy || analytics.status === 'loading',
            }, vibeBusy ? '正在整理…' : '用 DSH 学习分析'),
            h('button', {
              className: 'dsh-gtiit-btn',
              type: 'button',
              onClick: exportAnalytics,
              disabled: reportBusy || analytics.status === 'loading',
            }, reportBusy ? '导出中…' : '导出学情报告'),
          ),
          h('div', { className: 'dsh-gtiit-hint', style: { marginBottom: '10px' } },
            '“用 DSH 学习分析”会直接把当前学情、薄弱点和教师反馈整理到本对话中，不需要另外安装学习插件。只发送成绩与反馈摘要，不发送密码、令牌或文件。“导出学情报告”会生成可用 Excel 打开的 CSV，包含总览、各课程成绩项、作业状态和教师反馈。'),
          h('div', { className: 'dsh-gtiit-grid' },
            stats.map((stat) => h('div', { className: 'dsh-gtiit-stat', key: stat.label },
              h('div', { className: 'dsh-gtiit-stat-number' }, String(stat.value)),
              h('div', { className: 'dsh-gtiit-stat-label' }, stat.label),
            )),
          ),
          h('div', { className: 'dsh-gtiit-muted', style: { marginBottom: '10px' } }, data.dataNote || ''),
          (data.strengths && data.strengths.length > 0)
            ? h('div', { className: 'dsh-gtiit-panel' },
                h('div', { className: 'dsh-gtiit-setting-label' }, '相对优势项目'),
                h('div', { className: 'dsh-gtiit-muted' },
                  data.strengths.map((item, index) => h('span', { key: 'strength-' + index },
                    jumpLink(item.url, item.name || '项目', null, 'strength-link'),
                    ' ' + formatScore(item.percentage) + '%' + (index + 1 < data.strengths.length ? '；' : ''),
                  )),
                ),
              )
            : null,
          mistakes.length > 0
            ? h('div', { className: 'dsh-gtiit-panel' },
                h('div', { className: 'dsh-gtiit-setting-label' }, '失分题与反馈证据（' + mistakes.length + ' 项）'),
                h('div', { className: 'dsh-gtiit-hint', style: { marginBottom: '6px' } },
                  '只依据已公布的成绩、教师评语和已返回的批改证据整理；没有分数不等于零分。点击“解析这类错题”会请求当前 DSH 助手用' + languageLabel.label + '讲解，不推测教师没有写出的原因。'),
                h('div', { className: 'dsh-gtiit-list' },
                  mistakes.slice(0, 12).map((item, index) => h('div', { className: 'dsh-gtiit-item', key: 'mistake-' + item.courseId + '-' + item.itemId + '-' + index },
                    h('div', { className: 'dsh-gtiit-row' },
                      jumpLink(item.url, item.name || '未命名评分项', 'dsh-gtiit-item-title', 'mistake-link'),
                      h('span', { className: 'dsh-gtiit-pill ' + (item.percentage === null ? 'medium' : item.percentage < 60 ? 'high' : item.percentage < 85 ? 'medium' : '') },
                        item.percentage === null ? '仅有反馈' : formatScore(item.percentage) + '%'),
                    ),
                    h('div', { className: 'dsh-gtiit-item-meta' },
                      cleanText(item.courseName || '未命名课程') +
                      (item.moduleLabel ? ' · ' + cleanText(item.moduleLabel) : '') +
                      (item.formatted ? ' · 成绩 ' + cleanText(item.formatted) : '') +
                      (item.feedback ? ' · 教师反馈：' + cleanText(item.feedback).slice(0, 360) : ' · 暂无文字评语') +
                      ((item.feedbackFiles || []).length > 0 ? ' · 批改附件 ' + item.feedbackFiles.length + ' 个' : '')),
                    item.introFull ? h('div', { className: 'dsh-gtiit-item-meta', style: { marginTop: '4px', whiteSpace: 'pre-wrap' } },
                      (item.module === 'quiz' ? '原始题目：' : '作业题干：') + cleanText(item.introFull).slice(0, 420) + (String(item.introFull).length > 420 ? '……' : '')) : null,
                    item.module === 'quiz'
                      ? h('div', { className: 'dsh-gtiit-item-meta', style: { marginTop: '4px' } },
                          ((item.quizEvidence && item.quizEvidence.reviews && item.quizEvidence.reviews.length > 0)
                            ? 'Review 已读取：' + item.quizEvidence.reviews.length + ' 次作答，共 ' + item.quizEvidence.reviews.reduce((count, review) => count + (review.questions ? review.questions.length : 0), 0) + ' 题。完整逐题内容见「学习 → 错题复习」。'
                            : 'Review 尚未读取或 Moodle 未开放逐题内容；完整状态见「学习 → 错题复习」。') +
                          (item.reviewPdf ? ' 已生成 PDF：' + cleanText(item.reviewPdf.name) + '。' : ' Review PDF 尚未生成，可刷新或同步。'))
                      : null,
                    (item.feedbackFiles || []).slice(0, 3).map((file, fileIndex) => {
                      const url = file.url || file.fileurl || '';
                      const busy = previewBusy === 'feedback:\u0000' + url;
                      return h('button', {
                        key: 'feedback-file-' + fileIndex,
                        type: 'button',
                        className: 'dsh-gtiit-linkbtn',
                        style: { marginRight: '10px' },
                        disabled: mistakeBusy || previewBusy !== '',
                        title: '通过已登录的 Moodle 读取并打开批改附件',
                        onClick: () => openMistakeFeedback(item.courseId, item.courseName, file),
                      }, busy ? '正在打开批改附件…' : cleanText(file.name || '批改附件 ' + (fileIndex + 1)));
                    }),
                    item.module === 'quiz' && item.reviewPdf
                      ? h('div', { style: { marginTop: '4px' } }, h('button', {
                          type: 'button',
                          className: 'dsh-gtiit-linkbtn',
                          disabled: mistakeBusy || previewBusy !== '',
                          onClick: () => previewFile(item.courseId, item.reviewPdf),
                        }, previewBusy === String(item.courseId) + '\u0000' + String(item.reviewPdf.url) ? '正在打开 Review PDF…' : '打开已生成的 Review PDF：' + cleanText(item.reviewPdf.name)))
                      : null,
                  )),
                ),
              )
            : h('div', { className: 'dsh-gtiit-panel' },
                h('div', { className: 'dsh-gtiit-setting-label' }, '失分题与反馈证据'),
                h('div', { className: 'dsh-gtiit-hint' }, 'Moodle 暂未返回明确的低分项或教师反馈。可以先查看上面各课程中未公布成绩、缺交或待提交的项目，并在 Moodle 原页核对评分标准。'),
              ),
          (!data.courses || data.courses.length === 0) ? h('div', { className: 'dsh-gtiit-hint' }, '还没有课程学情数据。') : null,
          (data.courses || []).map((report) => {
            const courseStats = [
              '已公布评分项 ' + (report.gradedCount || 0) + ' 项',
              '未公布 ' + (report.pendingCount || 0) + ' 项',
              '缺交/草稿 ' + (report.missingCount || 0) + ' 项',
            ];
            if (report.nextDeadline) courseStats.push('下一截止 ' + formatFullDateTime(report.nextDeadline));
            return h('div', { className: 'dsh-gtiit-panel', key: 'analytics-' + report.id },
              h('div', { className: 'dsh-gtiit-row' },
                h('strong', null, jumpLink(report.url, report.name, null, 'course-report-link')),
                h('span', { className: 'dsh-gtiit-pill' }, (report.average === null || report.average === undefined ? '—' : formatScore(report.average) + '%') + ' 平均得分率'),
              ),
              h('div', { className: 'dsh-gtiit-muted', style: { marginTop: '4px' } }, courseStats.join(' · ')),
              (report.gaps || []).length > 0
                ? h('div', { className: 'dsh-gtiit-list', style: { marginTop: '8px' } },
                    report.gaps.map((gap, index) => h('div', { className: 'dsh-gtiit-item', key: 'gap-' + report.id + '-' + index },
                      h('div', { className: 'dsh-gtiit-row' },
                        h('span', { className: 'dsh-gtiit-pill ' + (gap.severity === 'high' ? 'high' : 'medium') }, gap.severity === 'high' ? '优先关注' : '需要巩固'),
                        jumpLink(gap.url, gap.title || '未命名缺口', 'dsh-gtiit-item-title', 'gap-link'),
                        h('button', {
                          className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
                          type: 'button',
                          style: { marginLeft: 'auto' },
                          title: '把这一类失分题、分数和教师反馈交给当前 DSH 对话进行讲解',
                          onClick: startMistakeAnalysis,
                          disabled: mistakeBusy || vibeBusy || analytics.status === 'loading',
                        }, mistakeBusy ? '正在整理…' : '解析这类错题'),
                      ),
                      h('div', { className: 'dsh-gtiit-item-meta' }, gap.detail || ''),
                    )),
                  )
                : h('div', { className: 'dsh-gtiit-muted', style: { marginTop: '8px' } },
                    report.gradedCount > 0 ? '已公布成绩中暂未发现低于 75% 的评分项。' : '暂无已公布成绩，请先核对下面的提交状态和待办。'),
              (report.strengths && report.strengths.length > 0)
                ? h('div', { className: 'dsh-gtiit-muted', style: { marginTop: '6px' } },
                    '相对优势：' + report.strengths.map((item, index) => h('span', { key: 'course-strength-' + index },
                      jumpLink(item.url, item.name || '项目', null, 'course-strength-link'),
                      ' ' + formatScore(item.percentage) + '%' + (index + 1 < report.strengths.length ? '；' : ''),
                    )))
                : null,
              h('details', { className: 'dsh-gtiit-details' },
                h('summary', null, '查看考试成绩项与作业提交明细（' + (report.items || []).length + ' 个成绩项，' + (report.assignments || []).length + ' 份作业）'),
                h('div', { className: 'dsh-gtiit-list', style: { marginTop: '6px' } },
                  (report.items || []).length === 0 ? h('div', { className: 'dsh-gtiit-muted' }, 'Moodle 未返回这门课的成绩项。') : null,
                  (report.items || []).map((item, index) => h('div', { className: 'dsh-gtiit-item', key: 'grade-' + report.id + '-' + index },
                    h('div', { className: 'dsh-gtiit-row' },
                      jumpLink(item.url, item.name || '未命名评分项', 'dsh-gtiit-item-title', 'grade-link'),
                      h('span', { className: 'dsh-gtiit-pill ' + (item.percentage !== null && item.percentage < 60 ? 'high' : item.percentage !== null && item.percentage < 75 ? 'medium' : '') },
                        item.percentage !== null ? formatScore(item.percentage) + '%' : (item.hidden ? '教师已隐藏' : '未公布')),
                    ),
                    h('div', { className: 'dsh-gtiit-item-meta' },
                      (item.formatted ? '成绩：' + item.formatted : (item.raw !== null && item.max !== null ? '成绩：' + item.raw + ' / ' + item.max : '尚无成绩')) +
                      (item.module ? ' · 模块 ' + item.module : '') + (item.feedback ? ' · 反馈：' + item.feedback : '')),
                  )),
                  (report.assignments || []).map((assignment, index) => h('div', { className: 'dsh-gtiit-item', key: 'assignment-' + report.id + '-' + index },
                    h('div', { className: 'dsh-gtiit-row' },
                      jumpLink(assignment.url, assignment.name || '未命名作业', 'dsh-gtiit-item-title', 'assignment-link'),
                      h('span', { className: 'dsh-gtiit-pill ' + (assignment.state === 'missing' || assignment.state === 'draft' ? 'high' : '') }, SUBMISSION_LABELS[assignment.state] || assignment.state || '状态未知'),
                    ),
                    h('div', { className: 'dsh-gtiit-item-meta' },
                      '截止：' + (assignment.dueDate ? formatFullDateTime(assignment.dueDate) : '未设置') +
                      (assignment.submittedAt ? ' · 提交于 ' + formatFullDateTime(assignment.submittedAt) : '') +
                      (assignment.grade !== null && assignment.grade !== undefined ? ' · 成绩 ' + formatScore(assignment.grade) : '')),
                  )),
                ),
              ),
            );
          }),
          (
            diagnosticGroups.some((entry) => Array.isArray(entry[1]) && entry[1].length > 0) ||
            Number(diagnostics.submissionUnavailable) > 0
          )
            ? h('details', { className: 'dsh-gtiit-details' },
                h('summary', null, '数据来源与缺失说明（学校接口能力诊断）'),
                h('div', { className: 'dsh-gtiit-muted', style: { marginTop: '6px' } },
                  diagnosticGroups.filter((entry) => Array.isArray(entry[1]) && entry[1].length > 0).map((entry) => h('div', { key: entry[0] }, entry[0] + '：' + entry[1].join('；'))),
                  Number(diagnostics.submissionUnavailable) > 0 ? h('div', null, '部分作业提交状态查询失败 ' + diagnostics.submissionUnavailable + ' 次。') : null,
                ),
              )
            : null,
        );
      };

      const renderMistakes = () => {
        const data = analytics.data || {};
        const allMistakes = Array.isArray(data.mistakes) ? data.mistakes : [];
        const groups = [];
        for (const item of allMistakes) {
          const courseKey = String(item.courseId || item.courseName || 'unknown');
          let course = groups.find((entry) => entry.key === courseKey);
          if (!course) {
            course = { key: courseKey, id: item.courseId, name: cleanText(item.courseName) || '未命名课程', chapters: [], count: 0 };
            groups.push(course);
          }
          const chapterKey = cleanText(item.chapter) || '未标注章节';
          let chapter = course.chapters.find((entry) => entry.name === chapterKey);
          if (!chapter) {
            chapter = { name: chapterKey, items: [] };
            course.chapters.push(chapter);
          }
          chapter.items.push(item);
          course.count += 1;
        }
        const languageValue = preferences.studyLanguage || 'english';
        const languageName = (LANGUAGE_OPTIONS.find((option) => option.value === languageValue) || { label: 'English' }).label;
        const loading = analytics.status === 'loading' || (analytics.status === 'idle' && !analytics.data);
        const summary = data.summary || {};
        const allKeys = Array.from(new Set(allMistakes.map(mistakeStudyKey)));
        const validKeys = new Set(allKeys);
        const pickedKeys = Object.keys(mistakePicked).filter((key) => validKeys.has(key) && mistakePicked[key] === true);
        const pickedSet = new Set(pickedKeys);
        const controlsDisabled = mistakeBusy === true || analytics.status === 'loading';
        const updateMistakeKeys = (keys, checked) => {
          setMistakePicked((previous) => {
            const next = Object.assign({}, previous);
            for (const key of keys) {
              if (checked) next[key] = true;
              else delete next[key];
            }
            return next;
          });
        };
        const longText = (value, limit) => String(value || '').trim().slice(0, limit || 16000);
        const reviewOutcomeLabels = { wrong: '错误', partial: '部分正确', unanswered: '未作答', right: '正确', unknown: '状态未标明' };
        const renderOriginalPrompt = (item) => {
          const prompt = longText(item.introFull);
          const originals = Array.isArray(item.introAttachments) ? item.introAttachments : [];
          if (!prompt && originals.length === 0) return null;
          return h('div', { className: 'dsh-gtiit-evidence' },
            h('div', { className: 'dsh-gtiit-evidence-label' }, item.module === 'quiz' ? '原始题目 / 作业题干' : '原始作业题干'),
            prompt ? h('div', { className: 'dsh-gtiit-evidence-text' }, prompt) : null,
            originals.length > 0
              ? h('div', { className: 'dsh-gtiit-row', style: { gap: '8px', flexWrap: 'wrap', marginTop: '4px' } },
                  h('span', { className: 'dsh-gtiit-sub' }, '原题附件：'),
                  originals.map((file, fileIndex) => {
                    const url = file.url || file.fileurl || '';
                    const busy = previewBusy === 'original:\u0000' + url;
                    return h('button', {
                      key: 'mistake-original-file-' + fileIndex,
                      type: 'button',
                      className: 'dsh-gtiit-linkbtn',
                      disabled: mistakeBusy || previewBusy !== '',
                      title: '通过已登录的 Moodle 读取并打开原题附件',
                      onClick: () => openMistakeFeedback(item.courseId, item.courseName, file, 'original'),
                    }, busy ? '正在打开原题附件…' : (cleanText(file.name || '原题附件 ' + (fileIndex + 1)) || '原题附件'));
                  }),
                )
              : null,
          );
        };
        const renderFeedbackFiles = (item) => {
          const files = Array.isArray(item.feedbackFiles) ? item.feedbackFiles : [];
          if (files.length === 0) return null;
          return h('div', { className: 'dsh-gtiit-row', style: { gap: '8px', flexWrap: 'wrap', marginTop: '4px' } },
            h('span', { className: 'dsh-gtiit-sub' }, '批改附件：'),
            files.map((file, fileIndex) => {
              const url = file.url || file.fileurl || '';
              const busy = previewBusy === 'feedback:\u0000' + url;
              return h('button', {
                key: 'mistake-feedback-file-' + fileIndex,
                type: 'button',
                className: 'dsh-gtiit-linkbtn',
                disabled: mistakeBusy || previewBusy !== '',
                title: '通过已登录的 Moodle 读取并打开批改附件',
                onClick: () => openMistakeFeedback(item.courseId, item.courseName, file),
              }, busy ? '正在打开批改附件…' : (cleanText(file.name || '批改附件') || '批改附件'));
            }),
          );
        };
        const renderQuizReview = (item) => {
          if (item.module !== 'quiz') return null;
          const evidence = item.quizEvidence;
          const pdf = item.reviewPdf;
          const header = h('div', { className: 'dsh-gtiit-evidence-label' }, '网页作业 Review 内容（以 Moodle 实际返回为准）');
          let pdfRow = null;
          if (pdf) {
            const busy = previewBusy === String(item.courseId) + '\u0000' + String(pdf.url);
            pdfRow = h('div', { style: { marginTop: '4px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
              h('span', { className: 'dsh-gtiit-sub' }, '已转换 PDF：'),
              h('button', {
                type: 'button',
                className: 'dsh-gtiit-linkbtn',
                disabled: mistakeBusy || previewBusy !== '',
                title: '打开本地生成的 Review PDF',
                onClick: () => previewFile(item.courseId, pdf),
              }, busy ? '正在打开 Review PDF…' : cleanText(pdf.name || 'Review.pdf') + '（' + (Number(pdf.bytes) > 0 ? Math.max(1, Math.round(Number(pdf.bytes) / 1024)) + ' KB' : 'PDF') + '）'),
            );
          } else {
            pdfRow = h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } }, '这项网页作业暂未生成 Review PDF；请先刷新错题或同步。若下方没有逐题内容，说明 Moodle 当前未开放该测验的 Review。');
          }
          if (!evidence) {
            return h('div', { className: 'dsh-gtiit-evidence' }, header, pdfRow,
              h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } }, '尚未读取这项测验的逐题 Review，可点击“刷新错题”重试。'));
          }
          const reviews = Array.isArray(evidence.reviews) ? evidence.reviews : [];
          return h('div', { className: 'dsh-gtiit-evidence' },
            header,
            pdfRow,
            evidence.note ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } }, evidence.note) : null,
            reviews.length === 0
              ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } }, 'Moodle 没有返回可显示的逐题 Review；不推测题目内容、我的作答或失分原因。')
              : reviews.map((review, reviewIndex) => {
                  const questions = Array.isArray(review.questions) ? review.questions : [];
                  const when = Number(review.timefinish) > 0 ? new Date(Number(review.timefinish) * 1000).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '';
                  return h('details', { key: 'quiz-review-' + reviewIndex, className: 'dsh-gtiit-details', open: reviewIndex === 0 },
                    h('summary', null, '第 ' + (Number(review.ordinal) || 1) + ' 次作答' + (when ? ' · ' + when : '') + ' · ' + questions.length + ' 题 · 成绩 ' + (cleanText(review.grade) || (review.sumgrades === null || review.sumgrades === undefined ? '未返回' : String(review.sumgrades)))),
                    questions.length === 0
                      ? h('div', { className: 'dsh-gtiit-hint' }, '本次作答没有返回逐题内容。')
                      : questions.map((question, questionIndex) => h('div', { key: 'quiz-question-' + questionIndex, className: 'dsh-gtiit-panel', style: { marginTop: '6px', padding: '10px' } },
                          h('div', { className: 'dsh-gtiit-row', style: { gap: '6px', flexWrap: 'wrap' } },
                            h('strong', null, '题目 ' + cleanText(question.number || question.slot || '') ),
                            h('span', { className: 'dsh-gtiit-sub' }, (reviewOutcomeLabels[question.outcome] || reviewOutcomeLabels.unknown) + ' · 得分 ' + (question.mark === null || question.mark === undefined ? '未返回' : question.mark) + ' / ' + (question.maxmark === null || question.maxmark === undefined ? '未返回' : question.maxmark)),
                          ),
                          h('div', { className: 'dsh-gtiit-evidence-text', style: { marginTop: '4px' } }, longText(question.text, 12000)),
                        )),
                    (Array.isArray(review.feedback) ? review.feedback : []).map((entry, feedbackIndex) => cleanText(entry.text)
                      ? h('div', { key: 'quiz-review-feedback-' + feedbackIndex, className: 'dsh-gtiit-hint', style: { marginTop: '5px', whiteSpace: 'pre-wrap' } }, '评分反馈' + (cleanText(entry.title) ? '（' + cleanText(entry.title) + '）' : '') + '：' + longText(entry.text, 4000))
                      : null),
                  );
                }),
          );
        };
        return h('div', null,
          h('div', { className: 'dsh-gtiit-learning-head' },
            h('div', { className: 'dsh-gtiit-learning-sub' },
              '找到 ' + allMistakes.length + ' 项可复习的证据，分布在 ' + groups.length + ' 门课程。勾选想复习的题目后，再交给 Vibe Study（' + languageName + '）。'),
          ),
          h('div', { className: 'dsh-gtiit-row dsh-gtiit-studybar', style: { marginTop: '16px', gap: '10px', flexWrap: 'wrap' } },
            h('span', { className: 'dsh-gtiit-studybar-count' }, '已选 ' + pickedKeys.length + ' / ' + allKeys.length + ' 项'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
              type: 'button',
              disabled: controlsDisabled || allKeys.length === 0,
              onClick: () => updateMistakeKeys(allKeys, true),
            }, '全选'),
            h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
              type: 'button',
              disabled: controlsDisabled || pickedKeys.length === 0,
              onClick: () => setMistakePicked({}),
            }, '清空'),
            h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-primary',
              type: 'button',
              disabled: controlsDisabled || pickedKeys.length === 0,
              onClick: () => startMistakeAnalysis(pickedKeys),
            }, mistakeBusy ? '正在准备错题资料…' : '开始错题复习' + (pickedKeys.length > 0 ? ' (' + pickedKeys.length + ')' : '')),
            h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', onClick: () => loadAnalytics(true), disabled: analytics.status === 'loading' }, analytics.status === 'loading' ? '读取中…' : '刷新错题'),
          ),
          h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '10px' } },
            '只把已勾选的题目、对应的已公布成绩、教师反馈、批改附件和 Quiz 错题证据交给学习引擎。没有教师评语时只呈现真实分数与问答材料，不猜测失分原因。'),
          data.generatedAt ? h('div', { className: 'dsh-gtiit-dash-card-note', style: { marginTop: '8px' } }, '数据更新于 ' + formatClock(Number(data.generatedAt) * 1000) + (summary.missingCount ? ' · 另有 ' + summary.missingCount + ' 项逾期或草稿待核查' : '')) : null,
          loading && allMistakes.length === 0
            ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '14px' } }, '正在读取成绩与反馈…')
            : analytics.status === 'failed'
              ? h('div', { style: { marginTop: '14px' } },
                  h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '10px' } }, analytics.error || '读取错题数据失败'),
                  h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadAnalytics(true) }, '重试'),
                )
              : allMistakes.length === 0
                ? h('div', { className: 'dsh-gtiit-empty', style: { marginTop: '14px' } }, '目前没有可解析的错题证据。未公布成绩、没有教师反馈的项目会继续保留为待确认，不当作错题。')
                : groups.map((course) => {
                    const courseKeys = Array.from(new Set(course.chapters.flatMap((chapter) => chapter.items.map(mistakeStudyKey))));
                    const coursePicked = courseKeys.filter((key) => pickedSet.has(key)).length;
                    return h('div', { key: 'mistake-course-' + course.key, className: 'dsh-gtiit-setting dsh-gtiit-mistake-course' },
                      h('div', { className: 'dsh-gtiit-mistake-course-head' },
                        h('label', { className: 'dsh-gtiit-checkline' },
                          h('input', {
                            type: 'checkbox',
                            checked: courseKeys.length > 0 && coursePicked === courseKeys.length,
                            disabled: controlsDisabled || courseKeys.length === 0,
                            'aria-label': '全选课程错题：' + course.name,
                            onChange: (event) => updateMistakeKeys(courseKeys, event.target.checked),
                          }),
                          h('span', { style: { fontSize: '15px', fontWeight: 650 } }, course.name + ' · ' + course.count + ' 项'),
                        ),
                        h('div', { className: 'dsh-gtiit-spacer' }),
                        h('span', { className: 'dsh-gtiit-muted' }, '已选 ' + coursePicked + ' / ' + courseKeys.length),
                      ),
                      course.chapters.map((chapter) => {
                        const chapterKeys = Array.from(new Set(chapter.items.map(mistakeStudyKey)));
                        const chapterPicked = chapterKeys.filter((key) => pickedSet.has(key)).length;
                        return h('div', {
                          key: 'mistake-chapter-' + course.key + '-' + chapter.name,
                          className: 'dsh-gtiit-mistake-chapter',
                        },
                          h('div', { className: 'dsh-gtiit-mistake-chapter-head' },
                            h('label', { className: 'dsh-gtiit-checkline' },
                              h('input', {
                                type: 'checkbox',
                                checked: chapterKeys.length > 0 && chapterPicked === chapterKeys.length,
                                disabled: controlsDisabled || chapterKeys.length === 0,
                                'aria-label': '全选章节错题：' + chapter.name,
                                onChange: (event) => updateMistakeKeys(chapterKeys, event.target.checked),
                              }),
                              h('span', { style: { fontSize: '13px', fontWeight: 650 } }, chapter.name),
                            ),
                            h('div', { className: 'dsh-gtiit-spacer' }),
                            h('span', { className: 'dsh-gtiit-sub' }, '已选 ' + chapterPicked + ' / ' + chapterKeys.length + ' 项'),
                          ),
                          chapter.items.map((item, index) => {
                            const key = mistakeStudyKey(item);
                            const checked = pickedSet.has(key);
                            return h('div', {
                              key: 'mistake-' + key + '-' + index,
                              className: 'dsh-gtiit-mistake-item' + (checked ? ' is-picked' : ''),
                            },
                              h('div', { className: 'dsh-gtiit-row', style: { alignItems: 'flex-start', gap: '10px', flexWrap: 'nowrap' } },
                                h('label', { className: 'dsh-gtiit-checkline', style: { alignItems: 'center', padding: '2px 0', flex: '0 0 auto' } },
                                  h('input', {
                                    type: 'checkbox',
                                    checked: checked,
                                    disabled: controlsDisabled,
                                    'aria-label': '选择错题：' + (cleanText(item.name) || '未命名评价项'),
                                    onChange: (event) => updateMistakeKeys([key], event.target.checked),
                                  }),
                                ),
                                h('div', { style: { flex: '1 1 260px', minWidth: 0 } },
                                  h('div', { className: 'dsh-gtiit-row', style: { gap: '8px', flexWrap: 'wrap' } },
                                    jumpLink(item.url, cleanText(item.name) || '未命名评价项', 'dsh-gtiit-item-title', 'mistake-link'),
                                    item.formatted ? h('span', { className: 'dsh-gtiit-sub' }, '成绩：' + cleanText(item.formatted)) : null,
                                    item.percentage !== null && item.percentage !== undefined ? h('span', { className: 'dsh-gtiit-sub' }, '得分率 ' + Number(item.percentage) + '%') : null,
                                  ),
                                  renderOriginalPrompt(item),
                                  cleanText(item.feedback) ? h('div', { style: { fontSize: '13px', lineHeight: 1.55, marginTop: '4px', whiteSpace: 'pre-wrap' } }, '教师反馈：' + cleanText(item.feedback).slice(0, 1600)) : (item.module === 'quiz' ? null : h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } }, 'Moodle 没有返回教师的文字评语；可结合分数与原始作答自查。')),
                                  renderFeedbackFiles(item),
                                  renderQuizReview(item),
                                  cleanText(item.onlineText) ? h('details', { style: { marginTop: '4px' } },
                                      h('summary', { style: { cursor: 'pointer', fontSize: '12px' } }, '查看我在 Moodle 的作答文本'),
                                      h('div', { style: { fontSize: '12px', lineHeight: 1.55, marginTop: '4px', whiteSpace: 'pre-wrap' } }, cleanText(item.onlineText).slice(0, 1600)),
                                    )
                                    : null,
                                ),
                              ),
                            );
                          }),
                        );
                      }),
                    );
                  }),
        );
      };

      const renderReminders = () => {
        if ((events.status === 'idle' || events.status === 'loading') && events.list.length === 0) return h('div', { className: 'dsh-gtiit-hint' }, '正在读取 DDL 提醒…');
        if (events.status === 'failed') {
          return h('div', null,
            h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, events.error || '读取提醒失败'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadEvents(false) }, '重试'),
          );
        }
        const now = Math.floor(Date.now() / 1000);
        const leadSeconds = Math.max(1, Number(preferences.reminderLeadHours) || 72) * 3600;
        const deadlines = events.list.filter((event) => REMINDER_KINDS.has(event.kind) && Number(event.timesort) >= now - EVENT_HISTORY_SECONDS);
        const overdue = deadlines.filter((event) => Number(event.timesort) < now - 60).slice().sort((a, b) => b.timesort - a.timesort);
        const due = deadlines.filter((event) => Number(event.timesort) >= now - 60).slice().sort((a, b) => a.timesort - b.timesort);
        const urgent = due.filter((event) => Number(event.timesort) - now <= leadSeconds);
        const later = due.filter((event) => Number(event.timesort) - now > leadSeconds);
        const relative = (seconds) => {
          const diff = Number(seconds) - now;
          if (diff <= 0) {
            const late = now - Number(seconds);
            if (late < 3600) return '已截止 ' + Math.max(1, Math.ceil(late / 60)) + ' 分钟';
            if (late < 86400) return '已截止 ' + Math.max(1, Math.ceil(late / 3600)) + ' 小时';
            return '已截止 ' + Math.floor(late / 86400) + ' 天';
          }
          if (diff < 3600) return Math.max(1, Math.ceil(diff / 60)) + ' 分钟后';
          if (diff < 86400) return Math.round(diff / 3600) + ' 小时后';
          return Math.floor(diff / 86400) + ' 天后';
        };
        const renderItem = (event) => {
          const diff = Number(event.timesort) - now;
          return h('div', { className: 'dsh-gtiit-item', key: String(event.id) },
            h('div', { className: 'dsh-gtiit-row' },
              h('span', { className: 'dsh-gtiit-cat tone-muted' }, EVENT_KINDS[event.kind] || '截止'),
              jumpLink(event.url, deadlineTitle(event, '未命名截止任务'), 'dsh-gtiit-item-title', 'deadline-link'),
              h('span', { className: 'dsh-gtiit-pill ' + (diff < 0 ? 'high' : diff <= leadSeconds ? 'medium' : '') }, relative(event.timesort)),
            ),
            h('div', { className: 'dsh-gtiit-item-meta' },
              formatFullDateTime(event.timesort) + ' · ' + (event.course || '未关联课程') +
              (event.action ? ' · ' + event.action : '') + (event.venue ? ' · 地点 ' + event.venue : '')),
          );
        };
        return h('div', null,
          h('div', { className: 'dsh-gtiit-toolbar' },
            h('span', { className: 'dsh-gtiit-sub' }, 'DDL 提醒 · 提前 ' + (Number(preferences.reminderLeadHours) || 72) + ' 小时'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => loadEvents(true), disabled: events.status === 'loading' }, '刷新'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: exportReminders, disabled: due.length === 0 }, '导出 .ics'),
          ),
          h('div', { className: 'dsh-gtiit-grid' },
            [
              { label: '需要优先处理（含已截止）', value: urgent.length + overdue.length },
              { label: '近 14 天已截止（请核对是否已交）', value: overdue.length },
              { label: '未来可查看的 DDL', value: due.length },
              { label: '提前提醒窗口（小时）', value: preferences.reminderLeadHours || 72 },
            ].map((stat) => h('div', { className: 'dsh-gtiit-stat', key: stat.label },
              h('div', { className: 'dsh-gtiit-stat-number' }, String(stat.value)),
              h('div', { className: 'dsh-gtiit-stat-label' }, stat.label),
            )),
          ),
          h('div', { className: 'dsh-gtiit-muted', style: { marginBottom: '10px' } },
            '站内会在 DSH 面板顶部提醒即将到期的作业、测验和考试。直接同步 Microsoft To Do 需要额外的 Microsoft Graph 授权，本插件不索取第三方账号；可用“导出 .ics”导入 Outlook 日历/任务，再按你的 Microsoft 账号设置同步。'),
          overdue.length > 0
            ? h('div', null,
                h('div', { className: 'dsh-gtiit-setting-label' }, '近 14 天已截止的 DDL'),
                h('div', { className: 'dsh-gtiit-muted', style: { marginBottom: '6px' } }, '这里只按截止时间判断，不等同于“未交”。是否已提交或仍需补交，请打开对应的 Moodle 原作业页确认。'),
                h('div', { className: 'dsh-gtiit-list', style: { marginTop: '6px', marginBottom: '12px' } }, overdue.map(renderItem)),
              )
            : null,
          h('div', { className: 'dsh-gtiit-setting-label' }, '优先处理（' + (Number(preferences.reminderLeadHours) || 72) + ' 小时内）'),
          urgent.length > 0
            ? h('div', { className: 'dsh-gtiit-list', style: { marginTop: '6px', marginBottom: '12px' } }, urgent.map(renderItem))
            : h('div', { className: 'dsh-gtiit-hint' }, '当前没有进入提醒窗口的 DDL。'),
          h('div', { className: 'dsh-gtiit-setting-label' }, '之后的 DDL'),
          later.length > 0
            ? h('div', { className: 'dsh-gtiit-list', style: { marginTop: '6px' } }, later.map(renderItem))
            : h('div', { className: 'dsh-gtiit-hint' }, '没有更多即将到来的 DDL。'),
        );
      };

      const renderLibrary = () => {
        if (library.status === 'idle' || (library.status === 'loading' && library.list.length === 0)) {
          return h('div', { className: 'dsh-gtiit-hint' }, '正在读取下载库…');
        }
        if (library.status === 'failed') {
          return h('div', null,
            h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, library.error || '读取下载库失败'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: loadLibrary }, '重试'),
          );
        }
        const all = library.list || [];
        const counts = Object.create(null);
        const formatCounts = Object.create(null);
        for (const record of all) {
          const key = Object.prototype.hasOwnProperty.call(FILE_CATEGORIES_BY_KEY, record.category) ? record.category : 'other';
          counts[key] = (counts[key] || 0) + 1;
          const formatKey = record.format || formatFor(record);
          formatCounts[formatKey] = (formatCounts[formatKey] || 0) + 1;
        }
        const filterChips = [{ key: 'all', label: '全部', count: all.length }].concat(
          FILE_CATEGORIES.filter((category) => counts[category.key]).map((category) => ({ key: category.key, label: category.label, count: counts[category.key] })),
        );
        const formatChips = [{ key: 'all', label: '全部格式', count: all.length }].concat(
          FORMAT_FILTERS.filter((key) => key !== 'all' && formatCounts[key]).map((key) => ({ key: key, label: formatLabel(key), count: formatCounts[key] })),
        );
        const visible = all.filter((record) =>
          (libraryFilter === 'all' || record.category === libraryFilter) &&
          (libraryFormatFilter === 'all' || (record.format || formatFor(record)) === libraryFormatFilter));
        const grouped = [];
        for (const record of visible) {
          const key = record.category || 'other';
          let group = grouped.find((item) => item.key === key);
          if (!group) {
            group = { key: key, label: (FILE_CATEGORIES_BY_KEY[key] && FILE_CATEGORIES_BY_KEY[key].label) || '其他资料', list: [] };
            grouped.push(group);
          }
          group.list.push(record);
        }
        return h('div', null,
          h('div', { className: 'dsh-gtiit-toolbar' },
            h('span', { className: 'dsh-gtiit-sub' }, '下载库 · 已记录 ' + all.length + ' 个文件 · 按资料类型和格式分组'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: repairNow, disabled: syncBusy || repairBusy || studyBusy !== '', title: '清理失效记录，并补下载已订阅但缺失的文件。' }, repairBusy ? '修复中…' : '修复'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: loadLibrary, disabled: library.status === 'loading' }, '刷新'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => reveal('', 'folder') }, '打开下载目录'),
          ),
          all.length === 0
            ? h('div', { className: 'dsh-gtiit-hint' }, '还没有下载记录。请先到“订阅”页勾选需要的资料并同步；已订阅文件也可以在“学习”页直接点击文件名，按需下载并用系统程序打开。')
            : h('div', null,
                h('div', { className: 'dsh-gtiit-cats' }, filterChips.map((chip) => h('button', {
                  key: chip.key,
                  className: 'dsh-gtiit-chip' + (libraryFilter === chip.key ? ' is-active' : ''),
                  type: 'button',
                  onClick: () => setLibraryFilter(chip.key),
                }, chip.label + ' ' + chip.count))),
                h('div', { className: 'dsh-gtiit-cats' }, formatChips.map((chip) => h('button', {
                  key: chip.key,
                  className: 'dsh-gtiit-chip' + (libraryFormatFilter === chip.key ? ' is-active' : ''),
                  type: 'button',
                  onClick: () => setLibraryFormatFilter(chip.key),
                }, chip.label + ' ' + chip.count))),
                visible.length === 0
                  ? h('div', { className: 'dsh-gtiit-hint' }, '当前筛选条件下没有已下载文件。')
                  : grouped.map((group) => {
                      const byFormat = [];
                      for (const record of group.list) {
                        const formatKey = record.format || formatFor(record);
                        let bucket = byFormat.find((item) => item.key === formatKey);
                        if (!bucket) {
                          bucket = { key: formatKey, list: [] };
                          byFormat.push(bucket);
                        }
                        bucket.list.push(record);
                      }
                      return h('div', { className: 'dsh-gtiit-setting', key: group.key },
                        h('div', { className: 'dsh-gtiit-setting-label' }, group.label + '（' + group.list.length + '）'),
                        byFormat.map((bucket) => h('div', { key: bucket.key, style: { marginTop: '4px' } },
                          h('div', { className: 'dsh-gtiit-muted', style: { fontWeight: '600' } }, formatLabel(bucket.key) + '（' + bucket.list.length + '）'),
                          h('div', { className: 'dsh-gtiit-list', style: { marginTop: '4px' } }, bucket.list.map((record, index) => h('div', { className: 'dsh-gtiit-item', key: String(record.url || record.path) + '-' + index },
                            h('div', { className: 'dsh-gtiit-item-title' },
                              h('button', {
                                className: 'dsh-gtiit-file-link',
                                type: 'button',
                                title: '用系统默认程序打开本地文件',
                                disabled: previewBusy !== '' || !record.url,
                                onClick: () => previewFile(record.courseId, record),
                              }, previewBusy === String(record.courseId) + '\u0000' + String(record.url) ? '正在打开…' : (record.name || '未命名文件')),
                            ),
                            h('div', { className: 'dsh-gtiit-item-meta' },
                              [record.term || '未识别学期', record.courseName || '未知课程', record.sectionName, record.downloadedAt ? formatFullDateTime(record.downloadedAt) : '', formatSize(record.bytes)].filter(Boolean).join(' · ')),
                            h('div', { className: 'dsh-gtiit-item-meta' }, record.path || ''),
                            h('button', {
                              className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
                              type: 'button',
                              style: { marginTop: '5px' },
                              onClick: () => reveal(record.path || '', 'folder'),
                            }, '定位文件'),
                          ))),
                        )),
                      );
                    }),
                library.status === 'loading' ? h('div', { className: 'dsh-gtiit-hint' }, '刷新中…') : null,
              ),
        );
      };

      const renderLearning = () => {
        if (learningView.status === 'idle' || (learningView.status === 'loading' && !learningView.data)) {
          return h('div', { className: 'dsh-gtiit-hint' }, '正在读取已订阅的学习资料…');
        }
        if (learningView.status === 'failed') {
          return h('div', null,
            h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, learningView.error || '读取学习资料失败'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: loadLearningView }, '重试'),
          );
        }
        const data = learningView.data || {};
        const summary = data.summary || {};
        const groups = Array.isArray(data.groups) ? data.groups : [];
        const fullUnits = new Map((Array.isArray(data.units) ? data.units : []).map((unit) => [unit.id, unit]));
        const selectedCount = Object.keys(studyPicked).filter((key) => studyPicked[key] && studyPicked[key].unitId && studyPicked[key].url).length;
        const noticeCount = Number(summary.newSubscribedFiles) || 0;
        const languageLabel = (value) => (LANGUAGE_OPTIONS.find((option) => option.value === value) || { label: value || 'English' }).label;
        const refresh = () => loadLearningView();
        if (Number(summary.subscribedUnits) === 0) {
          return h('div', { className: 'dsh-gtiit-learning-empty' },
            h('div', { className: 'dsh-gtiit-learning-empty-mark', 'aria-hidden': 'true' }, '📚'),
            h('div', { className: 'dsh-gtiit-learning-empty-title' }, '你还未订阅课程文件'),
            h('p', null, '到「订阅」勾选本学期要学习的资料组，订阅并下载后即可在这里开始学习、创建讲义或复习错题。'),
            h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-quiet',
              type: 'button',
              onClick: () => { setLearningPane('materials'); setTab('subscriptions'); },
            }, '去订阅课程文件'),
          );
        }
        return h('div', null,
          h('div', { className: 'dsh-gtiit-toolbar' },
            h('span', { className: 'dsh-gtiit-sub' }, '学习 · 已下载 ' + (summary.totalDownloads || 0) + ' 个文件 · 已订阅 ' + (summary.subscribedUnits || 0) + ' 项'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: refresh, disabled: studyBusy !== '' || syncBusy }, '刷新'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: () => syncNow(true), disabled: syncBusy || studyBusy !== '', title: '立即刷新并下载已订阅的新文件；此前误删的文件也会重新下载。' }, syncBusy ? '同步中…' : '立即同步'),
          ),
          noticeCount > 0
            ? h('div', { className: 'dsh-gtiit-dlbar', style: { margin: '0 0 12px' } },
                h('span', { className: 'dsh-gtiit-dlbar-path' }, '有 ' + noticeCount + ' 个新文件加入了已订阅的资料，可在下面勾选后开始学习。'),
              )
            : null,
          h('div', { className: 'dsh-gtiit-setting' },
            h('div', { className: 'dsh-gtiit-setting-label' }, '学习概览'),
            h('div', { className: 'dsh-gtiit-muted', style: { marginTop: '4px' } },
              '已学习 ' + (summary.studiedDownloads || 0) + ' 个文件 · 待学习 ' + (summary.unstudiedDownloads || 0) + ' 个文件 · 待学习资料组 ' + (summary.pendingUnits || 0) + ' 个'),
            h('div', { className: 'dsh-gtiit-hint' },
              '勾选本次想学的已下载文件，再点“用已勾选的资料开始学习”交给 Vibe Study（' + languageLabel(preferences.studyLanguage || 'english') + '）；或点“创建讲义”让 DSH 生成课程讲义（' + languageLabel(preferences.lectureLanguage || 'bilingual') + '）。讲义生成完后，在该回复下点「导出讲义 PDF」。旧版 DSH 可在本页下方粘贴正文导出。点击文件名会先把该文件保存到本地，再用系统默认程序打开；只会把勾选的本地文件路径交给所选学习引擎。语言可在“设置”中修改，两者默认依次为 English / 中英双语。'),
            h('div', { className: 'dsh-gtiit-row', style: { marginTop: '10px' } },
              h('button', {
                className: 'dsh-gtiit-btn dsh-gtiit-btn-quiet',
                type: 'button',
                disabled: studyBusy !== '' || selectedCount === 0,
                onClick: startSubscriptionStudy,
              }, studyBusy === 'study:selection' ? '正在准备学习资料…' : '用已勾选的资料开始学习' + (selectedCount > 0 ? ' (' + selectedCount + ')' : '')),
              h('button', {
                className: 'dsh-gtiit-btn dsh-gtiit-btn-black',
                type: 'button',
                disabled: studyBusy !== '' || selectedCount === 0,
                onClick: startLecture,
              }, studyBusy === 'study:selection' ? '正在准备…' : '创建讲义'),
              selectedCount > 0
                ? h('button', { className: 'dsh-gtiit-btn', type: 'button', disabled: studyBusy !== '', onClick: () => setStudyPicked({}) }, '清空勾选')
                : null,
              h('span', { className: 'dsh-gtiit-hint' }, selectedCount > 0 ? '已勾选 ' + selectedCount + ' 个文件。' : '还没有勾选文件。'),
            ),
          ),
          groups.map((group) => h('div', { className: 'dsh-gtiit-setting', key: 'learn-' + group.courseId },
                h('div', { className: 'dsh-gtiit-setting-label' }, group.courseName || '未命名课程'),
                (group.units || []).map((unit) => {
                  const full = fullUnits.get(unit.id) || { files: [] };
                  const files = Array.isArray(full.files) ? full.files : [];
                  const downloaded = files.filter((file) => file && file.downloaded && file.url);
                  const pickedInUnit = downloaded.filter((file) => Boolean(studyPicked[unit.id + '\u0000' + file.url])).length;
                  const allPicked = downloaded.length > 0 && pickedInUnit === downloaded.length;
                  return h('div', { key: unit.id, style: { padding: '8px 0', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
                    h('div', { className: 'dsh-gtiit-module-head', style: { flexWrap: 'wrap', alignItems: 'baseline', gap: '10px' } },
                      h('span', { className: 'dsh-gtiit-module-name', style: { fontWeight: 600 } }, unit.title || '未命名资料'),
                      h('span', { className: 'dsh-gtiit-muted' },
                        '已下载 ' + (unit.availableCount || 0) + '/' + (unit.fileCount || 0) + ' 个文件 · 已学习 ' + (unit.studiedCount || 0) + ' 个'),
                    ),
                    h('div', { className: 'dsh-gtiit-hint' },
                      (unit.lastStudiedAt ? '最近学习：' + formatFullDateTime(unit.lastStudiedAt) + '。' : ''),
                    ),
                    h('label', { className: 'dsh-gtiit-checkline', style: { alignItems: 'center', padding: '5px 0' } },
                      h('input', {
                        type: 'checkbox',
                        checked: allPicked,
                        disabled: studyBusy !== '' || downloaded.length === 0,
                        onChange: (event) => toggleStudyUnit({ id: unit.id }, downloaded, event.target.checked),
                      }),
                      h('span', null, '全选本组已下载文件（' + downloaded.length + ' 个）'),
                    ),
                    files.length === 0
                      ? h('div', { className: 'dsh-gtiit-hint' }, '这组资料还没有文件。')
                      : h('div', { className: 'dsh-gtiit-files', style: { marginLeft: '0' } }, files.map((file, index) => {
                          const key = unit.id + '\u0000' + file.url;
                          const ready = Boolean(file.downloaded && file.url);
                          const busy = previewBusy === String(group.courseId) + '\u0000' + String(file.url);
                          return h('div', { className: 'dsh-gtiit-file dsh-gtiit-checkline', key: unit.id + '-file-' + index, style: { alignItems: 'center' } },
                            h('input', {
                              type: 'checkbox',
                              checked: ready && Boolean(studyPicked[key]),
                              disabled: studyBusy !== '' || !ready,
                              'aria-label': '选择 ' + (file.name || '未命名文件') + ' 用于学习',
                              onChange: () => toggleStudyFile(unit.id, file.url),
                            }),
                            h('button', {
                              className: 'dsh-gtiit-file-link',
                              type: 'button',
                              title: '保存到本地并用系统默认程序打开',
                              disabled: previewBusy !== '' || !file.url || studyBusy === 'study:selection',
                              onClick: () => previewFile(group.courseId, file),
                            }, busy ? '正在打开…' : (file.name || '未命名文件')),
                            h('span', { className: 'dsh-gtiit-file-size' }, formatSize(file.size)),
                          );
                        })),
                  );
                }),
              )),
        );
      };

      const renderLearningWorkspace = () => h('div', { className: 'dsh-gtiit-learning-workspace' },
        h('div', { className: 'dsh-gtiit-subtabs', role: 'tablist', 'aria-label': '学习内容' },
          h('button', {
            className: 'dsh-gtiit-subtab' + (learningPane === 'materials' ? ' is-active' : ''),
            type: 'button',
            role: 'tab',
            'aria-selected': learningPane === 'materials',
            onClick: () => setLearningPane('materials'),
          }, '学习资料'),
          h('button', {
            className: 'dsh-gtiit-subtab' + (learningPane === 'mistakes' ? ' is-active' : ''),
            type: 'button',
            role: 'tab',
            'aria-selected': learningPane === 'mistakes',
            onClick: () => setLearningPane('mistakes'),
          }, '错题复习'),
        ),
        h('div', { className: 'dsh-gtiit-subtab-body', role: 'tabpanel' },
          learningPane === 'mistakes' ? renderMistakes() : renderLearning(),
          h(ManualLectureExport),
        ),
      );

      const renderSubscriptions = () => {
        if (subscriptions.status === 'idle' || (subscriptions.status === 'loading' && !subscriptions.data)) {
          return h('div', { className: 'dsh-gtiit-hint' }, '正在读取订阅目录…');
        }
        if (subscriptions.status === 'failed') {
          return h('div', null,
            h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, subscriptions.error || '读取订阅目录失败'),
            h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: loadSubscriptions }, '重试'),
          );
        }
        const data = subscriptions.data || {};
        const catalog = Array.isArray(data.units) ? data.units : [];
        const selectedCount = catalog.filter((unit) => unit.selected).length;
        const scopeLabel = (SEMESTER_SCOPE_OPTIONS.find((option) => option.value === semesterScopeValue(preferences.semesterScope)) || SEMESTER_SCOPE_OPTIONS[0]).label;
        const byCourse = [];
        for (const unit of catalog) {
          let entry = byCourse.find((item) => item.courseId === unit.courseId);
          if (!entry) {
            entry = { courseId: unit.courseId, courseName: unit.courseName || '未命名课程', units: [], sections: [] };
            byCourse.push(entry);
          }
          entry.units.push(unit);
          const sectionKey = unit.autoSectionKey || (String(unit.sectionId || 0) + ':' + String(unit.sectionName || ''));
          let section = entry.sections.find((item) => item.key === sectionKey);
          if (!section) {
            section = { key: sectionKey, name: unit.sectionName || '未分类资料', units: [] };
            entry.sections.push(section);
          }
          section.units.push(unit);
        }
        const renderUnit = (entry, unit) => {
          const expanded = previewUnit === unit.id;
          const previewFiles = Array.isArray(unit.files) ? unit.files : [];
          return h('div', { key: unit.id, style: { padding: '3px 0' } },
            h('div', { className: 'dsh-gtiit-row', style: { alignItems: 'center', gap: '8px', flexWrap: 'nowrap' } },
              h('label', { className: 'dsh-gtiit-checkline', style: { alignItems: 'center', padding: '3px 0', gap: '8px', flex: '1 1 auto', minWidth: 0 } },
                h('input', {
                  type: 'checkbox',
                  checked: unit.selected === true,
                  disabled: studyBusy !== '' || repairBusy,
                  onChange: () => toggleSubscription(unit),
                }),
                h('span', { style: { fontSize: '13px', lineHeight: 1.5, overflowWrap: 'anywhere' } }, cleanText(unit.title) || '未命名资料'),
              ),
              previewFiles.length > 0
                ? h('button', {
                    className: 'dsh-gtiit-expand-link',
                    type: 'button',
                    onClick: () => setPreviewUnit(expanded ? '' : unit.id),
                    title: '展开查看这组具体包含哪些文件，可逐个打开',
                  }, expanded ? '收起' : '展开')
                : null,
            ),
            expanded
              ? h('div', { style: { marginLeft: '22px', padding: '2px 0 6px' } },
                  previewFiles.map((file, fileIndex) => h('div', { key: unit.id + '-preview-' + fileIndex, className: 'dsh-gtiit-file dsh-gtiit-checkline', style: { alignItems: 'center', gap: '8px' } },
                    h('button', {
                      className: 'dsh-gtiit-file-link',
                      type: 'button',
                      title: '保存到本地并用系统默认程序打开',
                      disabled: previewBusy !== '' || !file.url,
                      onClick: () => previewFile(unit.courseId || entry.courseId, file),
                    }, previewBusy === String(unit.courseId || entry.courseId) + '\u0000' + String(file.url) ? '正在打开…' : (cleanText(file.name) || '未命名文件')),
                    h('span', { className: 'dsh-gtiit-file-size' }, formatSize(file.size)),
                  )),
                )
              : null,
          );
        };
        const renderSection = (entry, section) => {
          const sectionUnits = Array.isArray(section.units) ? section.units : [];
          const selectedInSection = sectionUnits.filter((unit) => unit.selected === true).length;
          const autoEnabled = Array.isArray(data.autoSections) && data.autoSections.includes(section.key);
          const individuallyExcluded = autoEnabled ? Math.max(0, sectionUnits.length - selectedInSection) : 0;
          return h('div', {
            key: 'catalog-' + entry.courseId + '-' + section.key,
            style: { marginTop: '12px' },
          },
            h('div', { className: 'dsh-gtiit-section-title', style: { fontSize: '13px', fontWeight: 650, marginBottom: '4px' } }, cleanText(section.name)),
            sectionUnits.length > 0
              ? h('label', { className: 'dsh-gtiit-checkline', style: { alignItems: 'center', padding: '3px 0', gap: '8px', fontSize: '12.5px' } },
                  h('input', {
                    type: 'checkbox',
                    checked: autoEnabled,
                    disabled: studyBusy !== '' || repairBusy,
                    'aria-label': '持续自动订阅本节新增资料组：' + cleanText(section.name),
                    onChange: () => toggleAutoSubscriptionSection(sectionUnits, cleanText(section.name)),
                  }),
                  h('span', { style: { fontWeight: 650 } }, '自动订阅本节新增资料组'),
                  h('span', { className: 'dsh-gtiit-sub' },
                    autoEnabled
                      ? '持续生效 · 已订阅 ' + selectedInSection + ' / ' + sectionUnits.length + ' 个'
                        + (individuallyExcluded > 0 ? ' · 其中 ' + individuallyExcluded + ' 个已单独取消，不会被规则重新勾选' : '')
                      : '当前已选 ' + selectedInSection + ' / ' + sectionUnits.length + ' 个 · 仅对现有资料组生效'),
                )
              : null,
            sectionUnits.map((unit) => renderUnit(entry, unit)),
          );
        };
        return h('div', null,
          h('div', { className: 'dsh-gtiit-toolbar' },
            h('span', { className: 'dsh-gtiit-sub' }, '资料订阅 · 已订阅 ' + selectedCount + ' / ' + catalog.length + ' 项'
              + ((Array.isArray(data.autoSections) && data.autoSections.length > 0) ? ' · 持续自动订阅规则 ' + data.autoSections.length + ' 条' : '')),
          ),
          h('div', { className: 'dsh-gtiit-setting' },
            h('div', { className: 'dsh-gtiit-setting-label' }, '订阅 + 学习'),
            h('div', { className: 'dsh-gtiit-hint' },
              '勾选单个资料组只订阅当前这一项；勾选章节的「自动订阅本节新增资料组」后，会同时订阅本节当前资料组，并在以后持续自动订阅同课程同章节新增的资料组。插件会自动下载已订阅资料组中的新文件（仍受下载偏好限制）；单独取消某个资料组后，它不会被规则重新勾选；关闭规则也不会取消现有订阅或删除旧文件。随后到「学习」勾选已下载的文件，即可开始学习、创建讲义或复习错题。当前目录范围：' + scopeLabel + '（可在“设置”调整）。'),
            h('div', { className: 'dsh-gtiit-row', style: { marginTop: '10px' } },
              h('button', {
                className: 'dsh-gtiit-btn dsh-gtiit-btn-quiet',
                type: 'button',
                onClick: () => { setLearningPane('materials'); setTab('learning'); },
              }, '去学习'),
              selectedCount === 0 ? h('span', { className: 'dsh-gtiit-sub' }, '先勾选想订阅的资料组') : h('span', { className: 'dsh-gtiit-sub' }, '已选 ' + selectedCount + ' 项，将自动下载新文件'),
            ),
          ),
          catalog.length === 0
            ? h('div', { className: 'dsh-gtiit-hint' }, '当前范围还没有发现可订阅的资料。请确认“设置”中的学期范围，或回到“总览”点“刷新”。')
            : byCourse.map((entry) => h('details', { key: 'catalog-' + entry.courseId, defaultOpen: true, style: { padding: '6px 0' } },
                h('summary', { style: { cursor: 'pointer', fontSize: '14px', fontWeight: 650, padding: '6px 0' } },
                  cleanText(entry.courseName)),
                h('div', { style: { marginTop: '4px' } }, entry.sections.map((section) => renderSection(entry, section))),
              )),
        );
      };

      const renderMailScheduleSettings = () => {
        const stored = mail.data || {};
        const settings = mailDraft || stored.settings || {
          enabled: false, scheduleTime: '07:30', maxMessages: 30, retentionDays: 14, autoLaunchOutlook: true,
        };
        return h('div', { className: 'dsh-gtiit-setting' },
          h('div', { className: 'dsh-gtiit-setting-label' }, '每日邮件摘要计划'),
          h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } },
            '默认不自动读取。启用后，在你设定的北京时间班次读取最近 24 小时的邮件；如果当天错过（例如电脑未开），会在下次启动后补做一次 7 天内已收到邮件的摘要。读取失败不会标记成功，并会在下一个检查周期重试。'),
          h('div', { className: 'dsh-gtiit-row', style: { gap: '14px', flexWrap: 'wrap', marginTop: '12px', alignItems: 'flex-end' } },
            h('label', { className: 'dsh-gtiit-checkline' },
              h('input', { type: 'checkbox', checked: settings.enabled === true, disabled: mailBusy !== '',
                onChange: (event) => setMailDraft({ ...settings, enabled: event.target.checked }) }),
              h('span', null, '启用每天自动摘要'),
            ),
            h('label', { className: 'dsh-gtiit-field', style: { margin: 0 } },
              h('span', null, '北京时间'),
              h('input', { className: 'dsh-gtiit-input', type: 'time', value: settings.scheduleTime || '07:30', disabled: mailBusy !== '',
                onChange: (event) => setMailDraft({ ...settings, scheduleTime: event.target.value }) }),
            ),
            h('label', { className: 'dsh-gtiit-field', style: { margin: 0 } },
              h('span', null, '最多邮件数'),
              h('input', { className: 'dsh-gtiit-input', type: 'number', min: 1, max: 100, value: settings.maxMessages || 30, disabled: mailBusy !== '',
                onChange: (event) => setMailDraft({ ...settings, maxMessages: Number(event.target.value) }) }),
            ),
            h('label', { className: 'dsh-gtiit-field', style: { margin: 0 } },
              h('span', null, '摘要保留天数'),
              h('input', { className: 'dsh-gtiit-input', type: 'number', min: 1, max: 365, value: settings.retentionDays || 14, disabled: mailBusy !== '',
                onChange: (event) => setMailDraft({ ...settings, retentionDays: Number(event.target.value) }) }),
            ),
          ),
          h('label', { className: 'dsh-gtiit-checkline', style: { marginTop: '10px' } },
            h('input', { type: 'checkbox', checked: settings.autoLaunchOutlook !== false, disabled: mailBusy !== '',
              onChange: (event) => setMailDraft({ ...settings, autoLaunchOutlook: event.target.checked }) }),
            h('span', null, 'Outlook 没打开时允许启动新版 Outlook，等待后重试（不会发送或修改邮件）'),
          ),
          h('div', { className: 'dsh-gtiit-row', style: { gap: '8px', marginTop: '12px', flexWrap: 'wrap' } },
            h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-primary', type: 'button', disabled: mailBusy !== '', onClick: saveMailSettings }, mailBusy === 'settings' ? '保存中…' : '保存邮件设置'),
          ),
          stored.lastSuccessAt ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '8px' } }, '上次成功：' + formatFullDateTime(Number(stored.lastSuccessAt)) + ' · 每天 ' + (stored.settings && stored.settings.scheduleTime || '07:30') + '（北京时间）' + (stored.settings && stored.settings.enabled ? ' · 自动摘要已开启' : ' · 自动摘要未开启')) : null,
          mail.error || stored.lastError ? h('div', { className: 'dsh-gtiit-error', style: { marginTop: '8px' } }, mail.error || stored.lastError) : null,
        );
      };

      const renderMail = () => {
        const stored = mail.data || {};
        const digests = Array.isArray(stored.digests) ? stored.digests : [];
        const labels = { action: '待行动', deadline: '截止 / 考试', course: '课程', event: '活动', notice: '通知', other: '其他' };
        const priorityLabels = { high: '高优先', normal: '普通', low: '低优先' };
        const digestRangeLabel = (digest) => {
          if (digest.rangeStartAt && digest.rangeEndAt) {
            return formatFullDateTime(Math.floor(Date.parse(digest.rangeStartAt) / 1000))
              + ' 至 ' + formatFullDateTime(Math.floor(Date.parse(digest.rangeEndAt) / 1000));
          }
          return '最近 ' + digest.windowHours + ' 小时';
        };
        const mailItem = (message, index) => h('div', {
          key: 'mail-item-' + (message.id || index) + '-' + index,
          className: 'dsh-gtiit-item',
          style: { borderLeft: '3px solid ' + (message.priority === 'high' ? '#c2413b' : message.category === 'deadline' ? '#c07a14' : '#d1d5db') },
        },
          h('div', { className: 'dsh-gtiit-row', style: { gap: '8px', flexWrap: 'wrap' } },
            h('span', { className: 'dsh-gtiit-cat tone-muted' }, labels[message.category] || '其他'),
            h('span', { className: 'dsh-gtiit-sub' }, priorityLabels[message.priority] || '普通'),
            message.unread ? h('span', { className: 'dsh-gtiit-pill medium' }, '未读') : null,
            message.hasAttachment ? h('span', { className: 'dsh-gtiit-sub' }, '有附件') : null,
            h('span', { className: 'dsh-gtiit-item-title', style: { fontWeight: message.unread ? 650 : 400 } }, String(message.subject || '（无主题）')),
          ),
          h('div', { className: 'dsh-gtiit-item-meta' },
            String(message.sender || '未知发件人') + ' · ' + (message.receivedAt
              ? formatFullDateTime(Math.floor(Date.parse(message.receivedAt) / 1000))
              : '时间未知' + (message.receivedText ? '（' + message.receivedText + '）' : ''))),
          message.analysis || message.summary
            ? h('div', { style: { fontSize: '13px', lineHeight: 1.55, marginTop: '5px' } }, '内容总结：' + ((message.analysis && message.analysis.summary) || message.summary))
            : (message.preview ? h('div', { className: 'dsh-gtiit-sub', style: { marginTop: '4px', lineHeight: 1.55 } }, message.preview) : null),
          message.analysis ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '3px' } },
            '分析来源：' + (message.analysis.source === 'dsh'
              ? ('DSH 模型 · ' + (message.analysis.modelProvider ? message.analysis.modelProvider + ' / ' : '') + (message.analysis.model || message.analysis.source) + (message.analysis.cached ? ' · 缓存' : ''))
              : (message.analysis.source === 'local' ? '本地规则（离线）' : (message.analysis.source === 'cached' ? '分析缓存' : ('AI · ' + (message.analysis.model || message.analysis.source))))) +
            (message.analysis.fallback ? ' · 未完成，已安全回退本地规则' : ' · 证据已核对') +
            (message.analysis.needsReply ? ' · 可能需要回复' : '')) : null,
          message.analysis && message.analysis.keyPoints && message.analysis.keyPoints.length > 0
            ? h('div', { className: 'dsh-gtiit-sub', style: { marginTop: '4px' } }, '要点：' + message.analysis.keyPoints.join('；')) : null,
          message.analysis && message.analysis.actionItems && message.analysis.actionItems.length > 0
            ? h('div', { className: 'dsh-gtiit-sub', style: { marginTop: '3px' } }, '待办：' + message.analysis.actionItems.join('；')) : null,
          message.analysis && message.analysis.deadlines && message.analysis.deadlines.length > 0
            ? h('div', { className: 'dsh-gtiit-sub', style: { marginTop: '3px' } }, '时间线索（请回原文核对）：' + message.analysis.deadlines.join('；')) : null,
          message.bodyUnavailable
            ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '3px' } }, '本次未读到正文，仅显示主题和列表预览；可保持 Outlook 在邮件页面并显示阅读窗格后重试。')
            : null,
        );
        return h('div', null,
          h('div', { className: 'dsh-gtiit-learning-head' },
            h('div', { className: 'dsh-gtiit-learning-title' }, 'Outlook 邮件摘要'),
            h('div', { className: 'dsh-gtiit-learning-sub' }, '只读取本机 Outlook 的邮件正文，不修改、发送或删除邮件。邮件正文只用于当次分析，本地只保留经过核对的简短摘要、要点和待办。'),
          ),
          notice ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '10px' } }, notice) : null,
          h('div', { className: 'dsh-gtiit-setting', style: { marginTop: '14px' } },
            h('div', { className: 'dsh-gtiit-setting-label' }, '生成邮件简报'),
            h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } }, '“立即读取并生成摘要”只读取最近 24 小时内收到的邮件；要生成其他时间段，请在下方选择起止时间。每日自动摘要和邮件数量上限请在“设置”中调整。'),
            h('div', { className: 'dsh-gtiit-row', style: { gap: '8px', marginTop: '10px', flexWrap: 'wrap' } },
              h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', disabled: mailBusy !== '', onClick: runMailNow }, mailBusy === 'run' ? '正在读取最近24小时…' : '立即读取并生成摘要'),
              h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', disabled: mailBusy !== '', onClick: loadMail }, '刷新'),
            ),
            mail.error || stored.lastError ? h('div', { className: 'dsh-gtiit-error', style: { marginTop: '8px' } }, mail.error || stored.lastError) : null,
          ),
          h('div', { className: 'dsh-gtiit-setting', style: { marginTop: '14px' } },
            h('div', { className: 'dsh-gtiit-setting-label' }, '按时间段生成历史摘要'),
            h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '4px' } }, '选择北京时间范围，可补生成指定时间段的简报。只读取该时间段内收到的邮件；最多 366 天，受设置中的最多邮件数限制。'),
            h('div', { className: 'dsh-gtiit-range-fields' },
              h('label', { className: 'dsh-gtiit-field' },
                h('span', null, '开始（北京时间）'),
                h('input', { className: 'dsh-gtiit-input', type: 'datetime-local', value: mailRange.start, disabled: mailBusy !== '',
                  onChange: (event) => setMailRange((previous) => ({ ...previous, start: event.target.value })) }),
              ),
              h('label', { className: 'dsh-gtiit-field' },
                h('span', null, '结束（北京时间）'),
                h('input', { className: 'dsh-gtiit-input', type: 'datetime-local', value: mailRange.end, disabled: mailBusy !== '',
                  onChange: (event) => setMailRange((previous) => ({ ...previous, end: event.target.value })) }),
              ),
            ),
            h('div', { className: 'dsh-gtiit-row', style: { gap: '8px', marginTop: '10px', flexWrap: 'wrap' } },
              h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-quiet', type: 'button', disabled: mailBusy !== '', onClick: runMailHistory }, mailBusy === 'history' ? '正在生成历史摘要…' : '生成历史摘要'),
              h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', disabled: mailBusy !== '', onClick: () => setMailRange(defaultMailHistoryRange()) }, '重置为过去48小时'),
            ),
          ),
          h('div', { className: 'dsh-gtiit-row', style: { marginTop: '18px', alignItems: 'center' } },
            h('div', { className: 'dsh-gtiit-setting-label', style: { margin: 0 } }, '历史摘要 · ' + digests.length + ' 份'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            digests.length > 0 ? h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', disabled: mailBusy !== '', onClick: clearMailDigests }, mailBusy === 'clear' ? '清空中…' : '清空全部摘要') : null,
          ),
          mail.status === 'loading' && !digests.length ? h('div', { className: 'dsh-gtiit-hint', style: { marginTop: '16px' } }, '正在读取邮件摘要…') : null,
          digests.length === 0 && mail.status !== 'loading'
            ? h('div', { className: 'dsh-gtiit-empty', style: { marginTop: '16px' } }, '还没有邮件摘要。先打开新版 Outlook 的「邮件」页面，再点「立即读取并生成摘要」或在上面选择时间段。')
            : digests.map((digest, digestIndex) => h('div', { key: 'mail-digest-' + (digest.id || digest.generatedAt + '-' + digestIndex), className: 'dsh-gtiit-setting', style: { marginTop: '14px' } },
                h('div', { className: 'dsh-gtiit-row', style: { flexWrap: 'wrap', gap: '8px', alignItems: 'center' } },
                  h('div', { className: 'dsh-gtiit-setting-label', style: { margin: 0 } }, (digestIndex === 0 ? '最新摘要' : '历史摘要') + ' · ' + formatFullDateTime(Math.floor(Date.parse(digest.generatedAt) / 1000))),
                  h('span', { className: 'dsh-gtiit-sub' }, '纳入 ' + digest.included + ' / 原始 ' + digest.total + ' 封 · 未读 ' + digest.unreadCount + ' · ' + digestRangeLabel(digest)),
                  h('div', { className: 'dsh-gtiit-spacer' }),
                  h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', disabled: mailBusy !== '', onClick: () => deleteMailDigest(digest) }, mailBusy === 'delete:' + digest.id ? '删除中…' : '删除'),
                ),
                digest.truncated ? h('div', { className: 'dsh-gtiit-hint' }, '邮件数超过上限，已按优先级与时间截断；可调整「最多邮件数」后重新生成。') : null,
                (Array.isArray(digest.warnings) && digest.warnings.length > 0) ? h('div', { className: 'dsh-gtiit-hint' }, digest.warnings.join('；')) : null,
                Array.isArray(digest.messages) && digest.messages.length > 0
                  ? h('div', { className: 'dsh-gtiit-list', style: { marginTop: '8px' } }, digest.messages.map(mailItem))
                  : h('div', { className: 'dsh-gtiit-hint' }, '这个时间窗口里没有可显示的邮件。'),
              )),
        );
      };

      const header = h('div', { className: 'dsh-gtiit-header' },
        h('div', { className: 'dsh-gtiit-heading' },
          h('div', { className: 'dsh-gtiit-title' }, 'GTIIT'),
          h('div', { className: 'dsh-gtiit-sub' }, '广东以色列理工学院 · Moodle'),
        ),
        h('div', { className: 'dsh-gtiit-spacer' }),
        profile && profile.fullname ? h('div', { className: 'dsh-gtiit-user' }, profile.fullname) : null,
        profile ? h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: logout, disabled: busy }, '退出') : null,
      );

      const reminderNow = Math.floor(Date.now() / 1000);
      const reminderLeadSeconds = Math.max(1, Number(preferences.reminderLeadHours) || 72) * 3600;
      const urgentReminderCount = phase === 'ready'
        ? events.list.filter((event) => REMINDER_KINDS.has(event.kind) &&
            Number(event.timesort) >= reminderNow &&
            Number(event.timesort) - reminderNow <= reminderLeadSeconds).length
        : 0;
      const newLearningCount = phase === 'ready'
        ? Number((subscriptions.data && subscriptions.data.summary && subscriptions.data.summary.newSubscribedFiles)
            || (learningView.data && learningView.data.summary && learningView.data.summary.newSubscribedFiles) || 0)
        : 0;
      const subscriptionCount = phase === 'ready'
        ? Number((subscriptions.data && subscriptions.data.summary && subscriptions.data.summary.subscribedUnits) || 0)
        : 0;

      const tabBar = phase === 'ready'
        ? h('div', { className: 'dsh-gtiit-tabs' },
            [
              { id: 'overview', label: '总览' },
              { id: 'schedule', label: '日程', count: urgentReminderCount },
              { id: 'learning', label: '学习', count: newLearningCount },
              { id: 'mail', label: '邮件', windowsOnly: true },
              { id: 'scheduling', label: '排课' },
              { id: 'subscriptions', label: '订阅', count: subscriptionCount },
              { id: 'library', label: '下载库' },
              { id: 'settings', label: '设置' },
            ].filter(Boolean).filter((entry) => !entry.windowsOnly || runtime.mailSupported !== false).map((entry) => h('button', {
              key: entry.id,
              className: 'dsh-gtiit-tab' + (tab === entry.id ? ' is-active' : ''),
              type: 'button',
              onClick: () => {
                if (entry.id === 'learning') setLearningPane('materials');
                setTab(entry.id);
              },
            }, entry.label, entry.count > 0 ? h('span', { className: 'dsh-gtiit-tab-count' }, String(entry.count)) : null)),
          )
        : null;

      let body = null;
      if (phase === 'loading') {
        body = h('div', { className: 'dsh-gtiit-hint' }, '正在读取登录状态…');
      } else if (phase === 'login') {
        body = h('div', { className: 'dsh-gtiit-login' },
          h('form', { className: 'dsh-gtiit-card', onSubmit: submit },
            h('div', { className: 'dsh-gtiit-card-title' }, '登录 GTIIT Moodle'),
            h('div', { className: 'dsh-gtiit-login-links' },
              h('button', {
                type: 'button',
                className: 'dsh-gtiit-linkbtn',
                onClick: () => openInlineBrowser('https://moodle.gtiit.edu.cn/moodle/login/index.php', 'Moodle 登录'),
              }, '在右侧内置浏览器登录'),
              h('button', {
                type: 'button',
                className: 'dsh-gtiit-linkbtn',
                onClick: () => openInlineBrowser('https://moodle.gtiit.edu.cn/moodle/login/forgot_password.php', 'Moodle 找回密码'),
              }, '忘记密码'),
            ),
            h('div', { className: 'dsh-gtiit-hint' },
              '可以直接在左侧填写账号密码，也可以在右侧内置浏览器完成 Office 365 / MFA 登录。'),
            h('div', { className: 'dsh-gtiit-hint' },
              '如果学校只开放 Microsoft / Office 365 单点登录，或管理员未启用 Mobile App 服务，请使用右侧内置浏览器登录。插件不会绕过验证码或 SSO。'),
            h('label', { className: 'dsh-gtiit-field' },
              h('span', null, '邮箱 / 账号'),
              h('input', {
                className: 'dsh-gtiit-input',
                type: 'text',
                autoComplete: 'username',
                autoCapitalize: 'none',
                spellCheck: false,
                placeholder: 'name@gtiit.edu.cn',
                value: form.username,
                disabled: busy,
                onChange: (event) => setForm(Object.assign({}, form, { username: event.target.value })),
              }),
            ),
            h('label', { className: 'dsh-gtiit-field' },
              h('span', null, '密码'),
              h('input', {
                className: 'dsh-gtiit-input',
                type: 'password',
                autoComplete: 'current-password',
                value: form.password,
                disabled: busy,
                onChange: (event) => setForm(Object.assign({}, form, { password: event.target.value })),
              }),
            ),
            h('label', { className: 'dsh-gtiit-checkline' },
              h('input', {
                type: 'checkbox',
                checked: form.remember !== false,
                disabled: busy,
                onChange: (event) => setForm(Object.assign({}, form, { remember: event.target.checked })),
              }),
              h('span', null, '在本机 DSH 凭据库中记住账号和密码，以便下次启动自动登录和续期（退出登录时会删除）'),
            ),
            error ? h('div', { className: 'dsh-gtiit-error' }, error) : null,
            h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-primary', type: 'submit', disabled: busy },
              busy ? '登录中…' : '登录'),
          ),
        );
      } else if (phase === 'error') {
        body = h('div', null,
          h('div', { className: 'dsh-gtiit-error', style: { marginBottom: '12px' } }, error || '出错了'),
          h('button', { className: 'dsh-gtiit-btn', type: 'button', onClick: bootstrap }, '重试'),
        );
      } else if (tab === 'overview') {
        body = renderDashboard();
      } else if (tab === 'learning') {
        body = renderLearningWorkspace();
      } else if (tab === 'mail') {
        body = renderMail();
      } else if (tab === 'scheduling') {
        body = h('div', { className: 'dsh-gtiit-empty' }, '排课功能开发中');
      } else if (tab === 'subscriptions') {
        body = renderSubscriptions();
      } else if (tab === 'library') {
        body = renderLibrary();
      } else if (tab === 'schedule') {
        body = renderSchedule();
      } else if (tab === 'settings') {
        body = h('div', null,
          h('div', { className: 'dsh-gtiit-setting' },
            h('div', { className: 'dsh-gtiit-setting-label' }, '提醒与学习语言'),
            h('div', { className: 'dsh-gtiit-hint', style: { marginBottom: '12px' } },
              '自动同步固定开启：每天检查一次，也会在下次启动时立即检查。同步只下载已订阅资料组中的新文件或远端已更新的文件，不按教授、格式或文件类型筛选。下方语言设置对之后创建的学习内容生效，错题学习使用这里的 Vibe Study 语言。'),
            h('label', { className: 'dsh-gtiit-field' },
              h('span', null, '同步与学习范围'),
              h('select', {
                className: 'dsh-gtiit-select',
                value: semesterScopeValue(preferences.semesterScope),
                disabled: settingsBusy,
                onChange: (event) => setPreferences(Object.assign({}, preferences, { semesterScope: event.target.value })),
              }, SEMESTER_SCOPE_OPTIONS.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
            ),
            h('div', { className: 'dsh-gtiit-hint', style: { marginBottom: '12px' } },
              '范围同时影响总览课程、订阅目录、错题复习和后续自动下载；切换不会删除已下载的旧文件。总览的「本学期出勤」由门户按当前学期提供。保存后立即生效。'),
            h('label', { className: 'dsh-gtiit-field' },
              h('span', null, '提前多久显示 DDL 提醒'),
              h('select', {
                className: 'dsh-gtiit-select',
                value: preferences.reminderLeadHours,
                disabled: settingsBusy,
                onChange: (event) => setPreferences(Object.assign({}, preferences, { reminderLeadHours: Number(event.target.value) || 72 })),
              },
                [
                  [24, '提前 24 小时'],
                  [48, '提前 48 小时'],
                  [72, '提前 3 天（72 小时）'],
                  [168, '提前 7 天（168 小时）'],
                ].map(([hours, label]) => h('option', { key: hours, value: hours }, label)),
              ),
            ),
            h('label', { className: 'dsh-gtiit-field' },
              h('span', null, 'Vibe Study 学习语言（含错题学习）'),
              h('select', {
                className: 'dsh-gtiit-select',
                value: preferences.studyLanguage || 'english',
                disabled: settingsBusy,
                onChange: (event) => setPreferences(Object.assign({}, preferences, { studyLanguage: event.target.value })),
              }, LANGUAGE_OPTIONS.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
            ),
            h('label', { className: 'dsh-gtiit-field' },
              h('span', null, 'DSH 讲义输出语言（含错题讲义）'),
              h('select', {
                className: 'dsh-gtiit-select',
                value: preferences.lectureLanguage || 'bilingual',
                disabled: settingsBusy,
                onChange: (event) => setPreferences(Object.assign({}, preferences, { lectureLanguage: event.target.value })),
              }, LANGUAGE_OPTIONS.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
            ),
            h('div', { className: 'dsh-gtiit-setting-actions' },
              h('button', {
                className: 'dsh-gtiit-btn dsh-gtiit-btn-primary',
                type: 'button',
                onClick: savePreferences,
                disabled: settingsBusy,
              }, settingsBusy ? '保存中…' : '保存设置'),
            ),
          ),
          runtime.mailSupported === false ? h('div', { className: 'dsh-gtiit-setting' },
            h('div', { className: 'dsh-gtiit-setting-label' }, 'macOS 兼容模式'),
            h('div', { className: 'dsh-gtiit-hint' },
              '本机 Outlook 邮件摘要仅支持 Windows，因此已在 macOS 隐藏邮件入口；Moodle、DDL、学情分析、下载、错题复习等核心功能仍可使用。'),
            runtime.pdfExportSupported === false ? h('div', { className: 'dsh-gtiit-hint' },
              '未检测到 Chrome、Edge、Chromium 或 Brave。网页作业 Review 的 PDF 生成需要其中之一；安装浏览器后重启 DSH，或设置环境变量 GTIIT_PDF_BROWSER 指向浏览器可执行文件的完整路径。') : h('div', { className: 'dsh-gtiit-hint' },
              '已检测到可用于生成本地 Review PDF 的浏览器：' + String(runtime.pdfBrowser || 'Chromium')),
          ) : renderMailScheduleSettings(),
          h('div', { className: 'dsh-gtiit-setting' },
            h('div', { className: 'dsh-gtiit-setting-label' }, '门户概览本地快照'),
            h('div', { className: 'dsh-gtiit-hint' },
              '最近一次完整同步的学情概览会保存在本机工作区的插件设置文件中，当前为本地明文存储、未额外加密；仅包含显示用的姓名、GPA/成功率/排名/学分、当前学期与课程、出勤汇总和同步时间。不保存登录令牌、Cookie、密码、学号、证件号或门户原始响应。断开门户或重启 DSH 不会删除快照；点击下方按钮可清除，之后成功完整同步时才会重新写入。'),
            h('div', { className: 'dsh-gtiit-setting-actions' },
              h('button', {
                className: 'dsh-gtiit-btn',
                type: 'button',
                onClick: clearPortalSnapshot,
                disabled: portalBusy || settingsBusy,
              }, portalBusy ? '正在处理…' : '清除已保存的门户概览快照'),
            ),
          ),
          h('div', { className: 'dsh-gtiit-setting' },
            h('div', { className: 'dsh-gtiit-setting-label' }, '下载目录'),
            h('div', { className: 'dsh-gtiit-setting-path' }, settingsDir || '读取中…'),
            h('div', { className: 'dsh-gtiit-hint' },
              '下载文件按“学期 / 课程 / Moodle 章节”分层保存在这里。目录不存在时会自动创建；远端同名文件有更新时会保留上一版本并替换为新版。这里不再提供按教授、格式或文件类型的下载偏好。'),
            h('div', { className: 'dsh-gtiit-setting-actions' },
              h('button', {
                className: 'dsh-gtiit-btn',
                type: 'button',
                onClick: pickDirectory,
                disabled: settingsBusy,
              }, settingsBusy ? '请稍候…' : '选择目录'),
              h('button', {
                className: 'dsh-gtiit-btn',
                type: 'button',
                onClick: () => applyDirectory(''),
                disabled: settingsBusy,
              }, '恢复默认'),
              h('button', {
                className: 'dsh-gtiit-btn',
                type: 'button',
                onClick: () => reveal('', 'folder'),
                disabled: settingsBusy || settingsDir === '',
              }, '打开'),
            ),
            h('div', { className: 'dsh-gtiit-setting-manual' },
              h('input', {
                className: 'dsh-gtiit-input',
                type: 'text',
                spellCheck: false,
                value: settingsInput,
                disabled: settingsBusy,
                placeholder: 'C:\\Users\\你\\Documents\\课件',
                onChange: (event) => setSettingsInput(event.target.value),
              }),
              h('button', {
                className: 'dsh-gtiit-btn dsh-gtiit-btn-primary',
                type: 'button',
                onClick: () => applyDirectory(settingsInput.trim()),
                disabled: settingsBusy,
              }, '保存'),
            ),
            h('div', { className: 'dsh-gtiit-hint' }, '手动填写时必须是完整绝对路径。'),
          ),
          h('div', { className: 'dsh-gtiit-setting' },
            h('div', { className: 'dsh-gtiit-setting-label' }, '已忽略且未完成项目'),
            h('div', { className: 'dsh-gtiit-hint' }, ignoredIds.length > 0
              ? '目前隐藏了 ' + ignoredIds.length + ' 条自动识别的截止、作业、测验或考试提醒；它们仍保留在下面，可逐条恢复或全部恢复显示。'
              : '目前没有已忽略的截止、作业、测验或考试项目。被忽略的提醒不会计入“即将到期”提醒。'),
            ignoredEvents.length > 0
              ? h('div', { className: 'dsh-gtiit-list', style: { marginTop: '8px' } },
                  ignoredEvents.map((event) => h('div', { className: 'dsh-gtiit-item', key: 'ignored-' + String(event.id) },
                    h('div', { className: 'dsh-gtiit-row', style: { alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                      h('span', { className: 'dsh-gtiit-cat tone-muted' }, EVENT_KINDS[event.kind] || '截止'),
                      h('span', { className: 'dsh-gtiit-item-title' }, cleanText(event.name) || '未命名项目'),
                      h('div', { className: 'dsh-gtiit-spacer' }),
                      h('button', {
                        className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
                        type: 'button',
                        disabled: settingsBusy,
                        onClick: () => saveIgnored(ignoredIds.filter((id) => String(id) !== String(event.id)), ignoredEvents.filter((item) => String(item.id) !== String(event.id))),
                      }, '恢复'),
                    ),
                    h('div', { className: 'dsh-gtiit-item-meta' },
                      [event.timesort ? formatFullDateTime(event.timesort) : '', cleanText(event.course) || ''].filter(Boolean).join(' · ')),
                  )),
                )
              : null,
            ignoredIds.length > 0
              ? h('div', { className: 'dsh-gtiit-setting-actions' },
                  h('button', {
                    className: 'dsh-gtiit-btn',
                    type: 'button',
                    onClick: () => saveIgnored([], []),
                    disabled: settingsBusy,
                  }, '全部恢复'),
                )
              : null,
          ),
        );
      } else {
        body = renderSubscriptions();
      }

      const noticeBar = notice !== ''
        ? h('div', { className: 'dsh-gtiit-notice' }, notice)
        : null;
      const reminderBanner = phase === 'ready' && urgentReminderCount > 0 && tab !== 'schedule'
        ? h('div', { className: 'dsh-gtiit-banner' },
            h('span', null, '有 ' + urgentReminderCount + ' 个作业 / 测验 / 考试即将在 ' + (Number(preferences.reminderLeadHours) || 72) + ' 小时内到期。'),
            h('button', { className: 'dsh-gtiit-btn dsh-gtiit-btn-sm', type: 'button', onClick: () => setTab('schedule') }, '查看日程'),
          )
        : null;
      const syncActive = syncBusy || Boolean(sync && (sync.active === true || sync.status === 'syncing'));
      const downloadBar = lastDownload && lastDownload.items.length > 0
        ? h('div', { className: 'dsh-gtiit-dlbar' },
            h('span', null, '已保存 ' + lastDownload.items.length + ' 个文件'),
            h('span', { className: 'dsh-gtiit-dlbar-path', title: lastDownload.root }, lastDownload.root),
            lastDownload.items.length === 1
              ? h('button', {
                  className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
                  type: 'button',
                  onClick: () => reveal(lastDownload.items[0].path || '', 'open'),
                }, '打开文件')
              : null,
            h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-sm',
              type: 'button',
              onClick: () => reveal(lastDownload.items[0].path || '', 'folder'),
            }, '打开文件夹'),
          )
        : null;

      const selectionBar = selectedItems.length > 0
        ? h('div', { className: 'dsh-gtiit-selbar' },
            h('span', null, '已选 ' + selectedItems.length + ' 个文件'),
            h('div', { className: 'dsh-gtiit-spacer' }),
            h('button', {
              className: 'dsh-gtiit-btn',
              type: 'button',
              onClick: () => setSelection({}),
              disabled: downloading !== null,
            }, '清空'),
            h('button', {
              className: 'dsh-gtiit-btn dsh-gtiit-btn-primary',
              type: 'button',
              onClick: () => runDownload(selectedItems),
              disabled: downloading !== null,
            }, downloading ? '下载中…' : '下载'),
          )
        : null;

      const split = phase === 'ready' && owner && tab === 'schedule' && owner === ww.owner && ww.task;
      const rightBrowser = inlineBrowser
        ? h(InlineBrowserPane, { url: inlineBrowser.url, title: inlineBrowser.title, close: () => setInlineBrowser(null) })
        : split ? h(BrowserPane, {
            task: split,
            close: cancelWebwork,
            reopen: () => openWebwork(split.entry, owner),
          }) : null;
      return h('div', { style: { height: '100%', width: '100%', minWidth: 0, minHeight: 0, containerType: 'inline-size' } },
        h('div', { className: 'gtiit-ww-layout' },
        h('style', null, '.gtiit-ww-layout{display:flex;height:100%;width:100%;min-width:0;min-height:0}.gtiit-ww-layout>.dsh-gtiit{flex:1;min-width:0}.gtiit-ww-pane{display:flex;flex-direction:column;min-height:0;min-width:0;border-left:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}.gtiit-ww-layout:has(aside.gtiit-ww-pane) .dsh-gtiit-tabs{flex-wrap:nowrap;max-width:calc(100% - 24px);margin:6px 12px;overflow:auto;white-space:nowrap;flex-shrink:0}.gtiit-ww-layout .dsh-gtiit-sched-actions{flex-wrap:wrap}@container (max-width:760px){.gtiit-ww-layout{flex-direction:column}.gtiit-ww-layout:has(.gtiit-ww-pane)>.dsh-gtiit{min-width:0}.gtiit-ww-layout>.gtiit-ww-pane{border-top:1px solid var(--dsw-alias-border-l1)}}'),
        h('div', { className: 'dsh-gtiit' },
        h('style', { key: 'style' }, CSS),
        header,
        tabBar,
        reminderBanner,
        noticeBar,
        downloadBar,
        h('div', { className: 'dsh-gtiit-body' }, body),
        selectionBar),
         rightBrowser),
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.inject(['workspaces'], scope => {
          workspaceList = scope.workspaces.list;
          scope.effect(() => () => { workspaceList = null; });
        });
        ctx.inject(['uiWorkspace', 'uiSession'], (scope) => {
          let lastSessionId = null;
          const currentSessionId = () => {
            try {
              const key = scope.uiSession.adapter.current.getSnapshot().key;
              return typeof key === 'string' && key.length > 0 ? key : null;
            } catch (failure) {
              return null;
            }
          };
          try {
            const mounted = scope.uiSession.adapter.current.getSnapshot();
            if (mounted && typeof mounted.key === 'string' && mounted.key.length > 0) lastSessionId = mounted.key;
          } catch (failure) {
            // The current session may not be available yet; retry when the user clicks.
          }
          getDshSessionId = () => currentSessionId() || lastSessionId;
          openNewDshConversation = async (purpose) => {
            const previous = currentSessionId() || lastSessionId;
            // DSH may reuse the current blank. The navigation callback identifies
            // the accepted session even when the selection key does not change.
            if (purpose === 'lecture' && typeof scope.uiWorkspace.openWorkspace === 'function') {
              const items = scope.get?.('workspaces')?.list?.getSnapshot()?.items || [];
              const workspace = items.find(item => item.sessionIds.includes(previous)) ||
                (items.length === 1 ? items[0] : null);
              if (workspace) {
                let accepted;
                await scope.uiWorkspace.openWorkspace(workspace.workspaceId, id => { accepted = id; });
                if (!accepted) throw new Error('新对话未打开，请重新选择工作区后重试。');
                return accepted;
              }
            }
            if (typeof scope.uiWorkspace.startSession !== 'function') throw new Error('DSH 没有提供新建对话接口');
            scope.uiWorkspace.startSession(undefined, {});
            for (let attempt = 0; attempt < 80; attempt += 1) {
              await new Promise((resolve) => setTimeout(resolve, 100));
              const next = currentSessionId();
              if (next && next !== previous) return next;
            }
            throw new Error('新对话创建超时，请稍后在左侧新会话中重试');
          };
          openDshConversation = async () => {
            const sessionId = getDshSessionId();
            if (!sessionId) return false;
            try {
              scope.uiWorkspace.openSession(sessionId);
              return true;
            } catch (failure) {
              return false;
            }
          };
          scope.effect(() => () => {
            getDshSessionId = null;
            openDshConversation = null;
            openNewDshConversation = null;
          });
        });
        // Opening links through the built-in browser is a desktop capability.
        // Keep it optional so the plugin still loads in profiles without it.
        ctx.inject(['sidebarRight'], (scope) => {
          const opener = async () => {
            const browserTabs = typeof scope.get === 'function' ? scope.get('sidebarRightTabs') : null;
            if (!browserTabs || typeof browserTabs.get !== 'function' || browserTabs.get('browser') === undefined) {
              throw new Error('当前环境没有注册 DSH 内置浏览器');
            }
            const openTab = () => scope.sidebarRight.openTab('browser', { params: { url: 'https://students.gtiit.edu.cn/' } });
            try {
              openTab();
              return;
            } catch (failure) {
              // The right Sidebar belongs to a conversation surface. While the
              // GTIIT main pane is active that surface is unmounted, so switch
              // back to the current conversation and wait for it to appear.
              if (typeof openDshConversation !== 'function' || !(await openDshConversation())) throw failure;
            }
            let lastError = null;
            for (let attempt = 0; attempt < 30; attempt += 1) {
              await new Promise((resolve) => setTimeout(resolve, 100));
              try {
                openTab();
                return;
              } catch (failure) {
                lastError = failure;
              }
            }
            throw lastError || new Error('DSH 切换会话后内置浏览器仍未就绪');
          };
          openDshPortalBrowser = opener;
          scope.effect(() => () => {
            if (openDshPortalBrowser === opener) openDshPortalBrowser = null;
          });
        });
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail', id: 'gtiit-lecture-pdf', order: 90,
        }, LectureTurnExport));

        if (typeof ctx.effect === 'function') ctx.effect(() => () => resetWebwork(0));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'gtiit',
          order: 30,
          label: 'GTIIT',
        }, SchoolIcon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'gtiit',
        }, SchoolPanel));
      },
    };
  },
});
