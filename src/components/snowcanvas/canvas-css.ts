// SNOWCANVAS canvas styles (theme variables, so dark mode follows the app).
export const CANVAS_CSS = `
.scv{margin:-24px;min-height:calc(100vh - 56px);background:var(--bg-primary,#F6F8FA);color:var(--text-primary);font-size:13px}
.scv-bar{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 18px;background:var(--bg-card,#fff);border-bottom:1px solid var(--bg-card-border,#E5E7EB)}
.scv-name{font-size:16px;font-weight:800;border:1px solid transparent;border-radius:6px;padding:4px 8px;background:transparent;color:var(--text-primary);min-width:320px}
.scv-name:hover,.scv-name:focus{border-color:var(--bg-card-border,#E5E7EB);outline:0}
.scv-badge{font-size:10px;font-weight:800;letter-spacing:.08em;padding:3px 8px;border-radius:99px;background:#11567F;color:#fff}
.scv-live{font-size:11px;color:#0F7B5F;white-space:nowrap}.scv-sp{flex:1}
.scv-seg{display:flex;gap:2px;padding:2px;border:1px solid var(--bg-card-border,#E5E7EB);border-radius:8px;background:var(--bg-primary,#F6F8FA)}
.scv-seg button{border:0;background:none;padding:5px 9px;border-radius:6px;font-size:11px;color:var(--text-secondary);cursor:pointer;white-space:nowrap}
.scv-seg .on{background:#11567F;color:#fff;font-weight:700}
.scv-btn{border:1px solid var(--bg-card-border,#D1D5DB);background:var(--bg-card,#fff);color:var(--text-primary);border-radius:7px;padding:6px 11px;font-size:12px;cursor:pointer;white-space:nowrap}
.scv-btn:hover{border-color:#29B5E8}.scv-btn:disabled{opacity:.5;cursor:default}
.scv-btn.primary{background:#11567F;border-color:#11567F;color:#fff;font-weight:700}.scv-btn.ghost{border-color:transparent}
.scv-saved{font-size:11px;color:var(--text-muted);white-space:nowrap}
.scv-pal-w{position:relative}.scv-pal{position:absolute;right:0;top:calc(100% + 6px);width:300px;background:var(--bg-card,#fff);border:1px solid var(--bg-card-border,#E5E7EB);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.14);padding:6px;z-index:60}
.scv-pal button{display:block;width:100%;text-align:left;border:0;background:none;padding:8px 10px;border-radius:7px;cursor:pointer;color:var(--text-primary)}
.scv-pal button:hover{background:var(--bg-primary,#F3F4F6)}.scv-pal b{display:block;font-size:12px}.scv-pal span{font-size:11px;color:var(--text-muted)}
.scv-canvas{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px;padding:18px;position:relative;
  background-image:linear-gradient(to right,transparent calc(100% - 1px),transparent 0)}
body.scv-dragging .scv-canvas{background-image:repeating-linear-gradient(to bottom,rgba(41,181,232,.08) 0 40px,transparent 40px 52px)}
body.scv-dragging{user-select:none;cursor:grabbing}
.scv-frame{position:relative;background:var(--bg-card,#fff);border:1px solid var(--bg-card-border,#E5E7EB);border-radius:12px;box-shadow:0 1px 2px rgba(0,0,0,.04);display:flex;flex-direction:column;min-width:0;transition:box-shadow .15s}
.scv-frame:hover{box-shadow:0 8px 24px rgba(0,53,69,.08)}
.scv-frame.t-kpi{border-top:3px solid #29B5E8}.scv-frame.t-narrative{background:#FFFDF5;border-left:3px solid #F59E0B}
html.dark .scv-frame.t-narrative{background:var(--bg-card)}
.scv-frame header{display:flex;align-items:center;gap:6px;height:38px;padding:0 8px 0 12px;cursor:grab;border-bottom:1px solid var(--bg-card-border,#F0F2F4)}
.scv-frame header input{flex:1;min-width:0;border:0;background:transparent;font-weight:700;font-size:12.5px;color:var(--text-primary);padding:2px 0;cursor:text}
.scv-frame header input:focus{outline:0}
.scv-frame header{position:relative}.scv-tools{position:absolute;right:6px;top:6px;display:flex;gap:2px;opacity:0;transition:opacity .15s;background:var(--bg-card,#fff);border-radius:6px;box-shadow:-10px 0 10px var(--bg-card,#fff)}.scv-frame:hover .scv-tools,.scv-tools:focus-within{opacity:1}.scv-tools.has-cm{opacity:1}
.scv-tools button{border:0;background:none;cursor:pointer;font-size:11px;padding:3px 6px;border-radius:5px;color:var(--text-secondary);position:relative}
.scv-tools button:hover{background:var(--bg-primary,#F3F4F6)}.scv-tools sup{position:absolute;top:-3px;right:-2px;background:#B42318;color:#fff;border-radius:99px;font-size:9px;padding:0 4px}
.scv-filt{border:1px solid #29B5E8;background:rgba(41,181,232,.1);color:#11567F;border-radius:99px;font-size:10px;padding:1px 7px;cursor:pointer;white-space:nowrap}
.scv-body{flex:1;min-height:0;padding:10px 12px;overflow:hidden}
.scv-h{position:absolute;z-index:5}.h-n,.h-s{left:12px;right:12px;height:8px;cursor:ns-resize}.h-n{top:-4px}.h-s{bottom:-4px}
.h-e,.h-w{top:12px;bottom:12px;width:8px;cursor:ew-resize}.h-e{right:-4px}.h-w{left:-4px}
.h-ne,.h-nw,.h-se,.h-sw{width:12px;height:12px}.h-ne{top:-5px;right:-5px;cursor:nesw-resize}.h-sw{bottom:-5px;left:-5px;cursor:nesw-resize}
.h-nw{top:-5px;left:-5px;cursor:nwse-resize}.h-se{bottom:-5px;right:-5px;cursor:nwse-resize}
.scv-frame:hover .h-se{background:linear-gradient(135deg,transparent 50%,#29B5E8 50%);border-radius:0 0 10px 0}
.scv-empty{color:var(--text-muted);font-size:12px;padding:8px 0}.scv-err{color:#B42318}
.scv-note{font-size:11px;color:var(--text-muted);margin-top:6px}.pos{color:#0F7B5F}.neg{color:#B42318}.muted{color:var(--text-muted)}
.scv-sub{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted);font-weight:700;margin-bottom:4px}
.scv-kpi-v{font-size:28px;font-weight:900;letter-spacing:-.02em;color:var(--text-primary);line-height:1.1}
.scv-kpi-s{font-size:11.5px;color:var(--text-secondary);margin-top:2px}
.scv-kpi-row{display:flex;gap:14px;margin-top:8px;font-size:10.5px;color:var(--text-muted)}
.scv-kpi-row span{display:flex;flex-direction:column}.scv-kpi-row b{font-size:13px;color:var(--text-primary)}.scv-kpi-row i{font-style:normal;font-size:10px}
.scv-chips{display:flex;flex-wrap:wrap;gap:4px;height:26px;overflow:hidden;margin-top:4px}
.scv-chips button{border:1px solid var(--bg-card-border,#E5E7EB);background:none;border-radius:99px;font-size:10px;padding:2px 8px;cursor:pointer;color:var(--text-secondary)}
.scv-chips button:hover{border-color:#29B5E8;color:#11567F}
.scv-grid-wrap{height:100%;overflow:auto}.scv-grid{width:100%;border-collapse:collapse;font-size:11.5px}
.scv-grid th{position:sticky;top:0;background:var(--bg-card,#fff);text-align:right;font-size:10px;color:var(--text-muted);font-weight:700;padding:5px 6px;border-bottom:1px solid var(--bg-card-border,#E5E7EB)}
.scv-grid th:first-child,.scv-grid td:first-child{text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:170px}
.scv-grid td{text-align:right;padding:5px 6px;border-bottom:1px solid var(--bg-card-border,#F0F2F4);font-variant-numeric:tabular-nums}
.scv-grid .fc{background:rgba(41,181,232,.07)}
.scv-grid td button{border:1px dashed transparent;background:none;font:inherit;color:#11567F;font-weight:700;cursor:text;padding:1px 4px;border-radius:4px}
.scv-grid td button:not(:disabled):hover{border-color:#29B5E8}.scv-grid td button:disabled{color:inherit;font-weight:400;cursor:default}
.scv-grid input{width:72px;text-align:right;font:inherit;border:1px solid #29B5E8;border-radius:4px;padding:1px 4px}
.scv-driver{display:flex;flex-direction:column;gap:4px}.scv-driver-h{font-size:11px;color:var(--text-muted);font-weight:700}
.scv-driver input[type=range]{width:100%;accent-color:#11567F;margin-top:6px}.scv-driver-f{display:flex;justify-content:space-between;align-items:center}
.scv-ov{margin-top:6px;border-top:1px solid var(--bg-card-border,#F0F2F4);padding-top:4px;font-size:10.5px;color:var(--text-muted)}
.scv-ov div{display:flex;justify-content:space-between;align-items:center;gap:6px}.scv-ov button{border:0;background:none;color:#B42318;cursor:pointer;font-size:10.5px}
.scv-two{display:grid;grid-template-columns:1fr 1fr;gap:12px;height:100%}
.scv-ins-r{display:grid;grid-template-columns:12px 1fr auto 56px;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--bg-card-border,#F0F2F4);font-size:12px}
.scv-ins-r .dot{width:8px;height:8px;border-radius:50%;background:#29B5E8}.scv-ins-r .dot.hot{background:#B42318;box-shadow:0 0 0 3px rgba(180,35,24,.15)}
.scv-ins-r .who{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.scv-ins-r .muted{font-size:10px;text-align:right}
.scv-narr{display:flex;flex-direction:column;height:100%;gap:6px}
.scv-narr textarea{flex:1;resize:none;border:0;background:transparent;font:inherit;font-size:13px;line-height:1.55;color:var(--text-primary);outline:0}
.scv-narr .scv-btn{align-self:flex-start}
.scv-cfg{position:absolute;z-index:30;top:40px;right:8px;width:260px;background:var(--bg-card,#fff);border:1px solid var(--bg-card-border,#E5E7EB);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.16);padding:10px;display:flex;flex-direction:column;gap:8px}
.scv-cfg-h{display:flex;justify-content:space-between}.scv-cfg-h button{border:0;background:none;cursor:pointer}
.scv-cfg label{display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:var(--text-muted);font-weight:700}
.scv-cfg select{font-size:12px;padding:4px 6px;border:1px solid var(--bg-card-border,#D1D5DB);border-radius:6px;background:var(--bg-card,#fff);color:var(--text-primary)}
.scv-cfg-v{display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:var(--text-muted);font-weight:700;max-height:150px;overflow:auto}
.scv-cfg-v label{flex-direction:row;align-items:center;gap:6px;font-weight:400;color:var(--text-primary);font-size:11.5px}
.scv-drawer{position:fixed;top:56px;right:0;bottom:0;width:420px;max-width:100%;z-index:70;background:var(--bg-card,#fff);border-left:1px solid var(--bg-card-border,#E5E7EB);box-shadow:-14px 0 40px rgba(0,0,0,.1);display:flex;flex-direction:column}
.scv-drawer-h{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:3px solid #29B5E8}.scv-drawer-h button{border:0;background:none;cursor:pointer;font-size:15px}
.scv-why{padding:14px 16px;white-space:pre-wrap;line-height:1.6;font-size:13px}
.scv-ground{margin:0 16px;font-size:11.5px;padding:8px 10px;border-radius:8px;background:var(--bg-primary,#F6F8FA)}
.scv-drawer details{margin:12px 16px}.scv-drawer summary{cursor:pointer;font-size:11.5px;color:var(--text-muted)}
.scv-drawer pre{white-space:pre-wrap;font-size:10.5px;background:var(--bg-primary,#F6F8FA);padding:10px;border-radius:8px;max-height:280px;overflow:auto}
.scv-cm{flex:1;overflow:auto;padding:12px 16px;display:flex;flex-direction:column;gap:10px}
.scv-cm>div{border:1px solid var(--bg-card-border,#E5E7EB);border-left:3px solid #F59E0B;border-radius:8px;padding:8px 10px}
.scv-cm>div.res{opacity:.55;border-left-color:#0F7B5F}.scv-cm span{font-size:10.5px;color:var(--text-muted)}.scv-cm p{margin:4px 0}
.scv-cm button{border:0;background:none;color:#11567F;cursor:pointer;font-size:11px;padding:0}
.scv-cm-f{display:flex;gap:8px;padding:12px 16px;border-top:1px solid var(--bg-card-border,#E5E7EB)}
.scv-cm-f input{flex:1;border:1px solid var(--bg-card-border,#D1D5DB);border-radius:6px;padding:8px}.scv-cm-f button{background:#11567F;color:#fff;border:0;border-radius:6px;padding:0 14px;font-weight:700;cursor:pointer}
.scv-present{position:fixed;inset:0;z-index:200;background:#fff;color:#24323D;display:flex;flex-direction:column;padding:28px 6vw}
.scv-present-h{display:flex;justify-content:space-between;font-size:12px;color:#8A999E;letter-spacing:.08em;text-transform:uppercase}
.scv-present h2{font-size:clamp(1.6rem,2.6vw,2.6rem);font-weight:900;color:#003545;margin:18px 0 12px;letter-spacing:-.015em}
.scv-present-b{flex:1;min-height:0;border:1px solid #DCE6EA;border-radius:14px;padding:22px;overflow:hidden}
.scv-present-b .scv-kpi-v{font-size:64px}.scv-present-b .scv-narr textarea{font-size:22px}
.scv-present-c{margin-top:10px;border-left:3px solid #F59E0B;padding:6px 12px;font-size:14px;background:#FFFDF5}
.scv-present-f{display:flex;justify-content:center;gap:10px;margin-top:14px}
.scv-present-f button{border:1px solid #DCE6EA;background:#fff;border-radius:7px;padding:7px 14px;cursor:pointer}
.scv-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:300;background:#003545;color:#fff;padding:10px 16px;border-radius:9px;font-size:12.5px;box-shadow:0 12px 30px rgba(0,0,0,.2)}
@media(max-width:1100px){.scv-two{grid-template-columns:1fr}.scv-name{min-width:180px}}
`;
