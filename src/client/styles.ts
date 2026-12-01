/**
 * 面板样式：单张共享样式表，随 fiber 安装/卸载（热重载不留残片）。
 * 配色全部走平台的 --dsw-* 变量（自动适配明暗主题），附兜底值。
 */
const CSS = `
.tp-toggle{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:4px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#818b98);cursor:pointer;font-size:13px;line-height:18px}
.tp-toggle:hover,.tp-toggle:focus-visible{color:var(--dsw-alias-label-secondary,#59636e);background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-toggle[data-active]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-toggle svg{flex:none}

.tp-overlay{position:absolute;inset:0;display:flex;background:transparent;transition:left .2s ease}
.tp-panel{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;border-left:1px solid var(--dsw-alias-border-l2,#d1d9e0);background:var(--dsw-alias-bg-base,var(--dsw-specific-menu,#ffffff));overflow:hidden;color:var(--dsw-alias-label-primary,#1f2328)}
.tp-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;border-bottom:1px solid var(--dsw-alias-border-l2,#d1d9e0)}
.tp-head-title{font-size:15px;font-weight:600}
.tp-head-actions{display:flex;align-items:center;gap:4px}
.tp-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#59636e);cursor:pointer}
.tp-icon-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-body{flex:1;min-height:0;overflow:auto;padding:16px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2,#c8d1da);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2,#a9b5c0)}
.tp-center{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:10px;color:var(--dsw-alias-label-tertiary,#818b98);font-size:14px}
.tp-status{display:flex;align-items:center;gap:8px;padding:8px 16px;border-top:1px solid var(--dsw-alias-state-error-primary,#e5484d);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 10%,transparent);color:var(--dsw-alias-state-error-primary,#e5484d);font-size:13px}
.tp-status button{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border:1px solid currentColor;border-radius:6px;background:transparent;color:inherit;cursor:pointer;font-size:13px}
.tp-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;line-height:18px}
.tp-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-btn[data-primary]{border-color:transparent;background:var(--dsw-alias-brand-primary,#2f81f7);color:#fff}
.tp-btn[data-primary]:hover{filter:brightness(.95)}
.tp-btn:disabled{opacity:.5;cursor:not-allowed}
.tp-btn[data-saved]{border-color:var(--dsw-alias-state-success-primary,#2da44e);color:var(--dsw-alias-state-success-primary,#2da44e)}
.tp-btn[data-danger]{border-color:var(--dsw-alias-state-error-primary,#e5484d);background:var(--dsw-alias-state-error-primary,#e5484d);color:#fff}
.tp-btn[data-danger]:hover{filter:brightness(.95)}
.tp-btn[data-saved] svg{fill:currentColor;stroke:none}

/* 单页布局：上区三列（月历宽 + 日/周任务窄列），下区项目卡 */
.tp-board-top{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:stretch}
.tp-board-cal{min-width:0}
.tp-board-narrow{min-width:0;padding-left:14px;border-left:1px solid var(--dsw-alias-border-l2,#d1d9e0);max-height:var(--tp-top-h,none);overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2,#c8d1da);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2,#a9b5c0)}
.tp-board-projects{margin-top:20px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l2,#d1d9e0)}
.tp-section-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.tp-section-title{font-size:14px;font-weight:600;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-archive-wrap{position:relative}
.tp-archive-btn[data-open]{border-color:var(--dsw-alias-brand-primary,#2f81f7);color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-archive-backdrop{position:fixed;inset:0;z-index:30}
.tp-archive-pop{position:absolute;right:0;top:calc(100% + 6px);z-index:31;display:flex;flex-direction:column;gap:2px;min-width:220px;max-height:280px;overflow:auto;padding:6px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,#fff));box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.2))}
.tp-archive-pop-title{font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);padding:2px 8px 4px}
.tp-archive-pop-empty{padding:10px 8px;font-size:13px;color:var(--dsw-alias-label-tertiary,#818b98);text-align:center}
.tp-archive-item{display:flex;align-items:center;gap:8px;padding:7px 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;text-align:left}
.tp-archive-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-archive-item-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* 项目「更多」菜单 */
.tp-proj-menu-wrap{position:relative}
.tp-proj-more[data-open]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-menu-backdrop{position:fixed;inset:0;z-index:31}
.tp-proj-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:32;display:flex;flex-direction:column;gap:2px;min-width:140px;padding:4px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,#fff));box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.2))}
.tp-menu-item{display:flex;align-items:center;gap:7px;padding:6px 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;text-align:left}
.tp-menu-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-menu-item[data-danger]{color:var(--dsw-alias-state-error-primary,#e5484d)}
.tp-menu-item-mark{display:inline-block;width:14px;flex:none;color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-menu-item[data-active]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-menu-color{display:flex;flex-direction:column;align-items:stretch;padding:0;gap:2px}
.tp-menu-color:hover{background:transparent}
.tp-menu-item-btn{display:flex;align-items:center;gap:7px;padding:6px 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:13px;text-align:left}
.tp-menu-item-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-menu-item-btn[data-open]{color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-color-dot{display:inline-block;width:14px;height:14px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);box-sizing:border-box}
.tp-menu-palette{display:flex;gap:4px;padding:2px 8px 8px;flex-wrap:wrap;max-width:140px}
.tp-archive-color-dot{flex:none;width:10px;height:10px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);box-sizing:border-box}

/* 设置页 */
.tp-settings{display:flex;flex-direction:column;gap:18px;max-width:560px}
.tp-settings-group{display:flex;flex-direction:column;gap:2px}
.tp-settings-group-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-secondary,#59636e);margin-bottom:4px}
.tp-setting-row{display:flex;align-items:center;gap:12px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;background:var(--dsw-alias-bg-layer-2,transparent);cursor:pointer}
.tp-setting-row:hover{border-color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-setting-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.tp-setting-label{font-size:14px;color:var(--dsw-alias-label-primary,#1f2328)}
.tp-setting-desc{font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-setting-switch{flex:none;width:36px;height:20px;accent-color:var(--dsw-alias-brand-primary,#2f81f7);cursor:pointer}
.tp-settings-note{font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98)}

/* 删除确认弹窗 */
.tp-confirm-backdrop{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-overlay,rgba(0,0,0,.45))}
.tp-confirm-box{display:flex;flex-direction:column;gap:10px;width:min(360px,90vw);padding:16px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:12px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2,#fff));box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.2));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-confirm-title{font-size:15px;font-weight:600}
.tp-confirm-message{font-size:13px;line-height:19px;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-confirm-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}

/* 常用标签条 */
.tp-presets{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:8px 10px;margin-bottom:12px;border:1px dashed var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px}
.tp-presets-label{flex:none;font-size:13px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-presets-hint{font-size:13px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-preset-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 5px 2px 9px;border-radius:6px;background:var(--chip,#60a5fa);color:#fff;font-size:13px;line-height:22px;cursor:grab;user-select:none}
.tp-preset-chip:active{cursor:grabbing}
.tp-preset-chip:hover{filter:brightness(.94)}
.tp-preset-del{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border:0;border-radius:50%;background:rgba(0,0,0,.18);color:#fff;font-size:11px;line-height:1;cursor:pointer;padding:0}
.tp-preset-del:hover{background:rgba(0,0,0,.4)}

/* 月历 */
.tp-cal-nav{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.tp-cal-title{font-size:16px;font-weight:600}
.tp-cal-nav-side{display:flex;align-items:center;gap:6px}
.tp-cal-week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:6px}
.tp-cal-weekday{text-align:center;font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);padding:1px 0}
.tp-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.tp-cal-cell{position:relative;min-height:54px;padding:4px 5px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:var(--dsw-alias-bg-base,transparent);display:flex;flex-direction:column;gap:3px;overflow:hidden;transition:box-shadow .12s ease}
.tp-cal-cell:hover{box-shadow:var(--dsw-shadow-lv2,0 2px 8px rgba(0,0,0,.18))}
.tp-cal-cell[data-other]{opacity:.45}
.tp-cal-cell[data-today]{border-color:var(--dsw-alias-brand-primary,#2f81f7);box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary,#2f81f7)}
.tp-cal-cell[data-today]:hover{box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary,#2f81f7),var(--dsw-shadow-lv2,0 2px 8px rgba(0,0,0,.18))}
.tp-cal-cell[data-drop]{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-cal-cell[data-selected]{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2f81f7) 6%,transparent)}
.tp-cal-day{display:flex;align-items:center;justify-content:space-between;font-size:13px;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-cal-day[data-today]{color:var(--dsw-alias-brand-primary,#2f81f7);font-weight:700}
.tp-cal-plus{position:absolute;top:4px;right:4px;display:none;width:18px;height:18px;align-items:center;justify-content:center;border:0;border-radius:5px;background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-tertiary,#818b98);cursor:pointer}
.tp-cal-cell:hover .tp-cal-plus{display:inline-flex}
.tp-cal-plus:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-cal-chip{display:block;width:100%;padding:1px 6px;border:0;border-radius:5px;color:#fff;font-size:12px;line-height:17px;text-align:left;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;cursor:pointer;background:var(--chip)}
.tp-cal-chip:hover{filter:brightness(.92)}
.tp-cal-dot{align-self:flex-start;display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--dsw-alias-state-warn-primary,#b8860b)}
.tp-cal-dot::before{content:'';width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-warn-primary,#b8860b)}
.tp-tagedit{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:10px;margin-bottom:12px;background:var(--dsw-alias-bg-base,transparent)}
.tp-tagedit-title{font-size:13px;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-tagedit-input{width:100%;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.04));color:var(--dsw-alias-label-primary,#1f2328);font-size:14px;outline:none;box-sizing:border-box}
.tp-tagedit-input:focus{border-color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-tagedit-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.tp-tagedit-colors{display:flex;gap:4px}
.tp-tagedit-swatch{width:18px;height:18px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0}
.tp-tagedit-swatch[data-active]{border-color:var(--dsw-alias-label-primary,#1f2328);box-shadow:0 0 0 2px var(--dsw-alias-bg-base,#fff) inset}
.tp-tagedit-actions{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}

/* checklist */
.tp-check-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.tp-check-title{font-size:14px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tp-check-nav{display:flex;align-items:center;gap:4px;margin-bottom:10px}
.tp-check-progress{display:flex;align-items:center;gap:6px;margin-left:auto;flex:1;min-width:40px}
.tp-check-bar{flex:1;height:6px;border-radius:3px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.08));overflow:hidden}
.tp-check-bar-fill{height:100%;border-radius:3px;background:var(--dsw-alias-state-success-primary,#2da44e);transition:width .2s}
.tp-check-count{font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);white-space:nowrap}
.tp-check-add{display:flex;gap:8px;margin-bottom:12px}
.tp-check-input{flex:1;min-width:0;padding:7px 10px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:8px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.04));color:var(--dsw-alias-label-primary,#1f2328);font-size:14px;outline:none}
.tp-check-input:focus{border-color:var(--dsw-alias-brand-primary,#2f81f7)}
.tp-check-list{display:flex;flex-direction:column;gap:2px}
.tp-check-item{display:flex;flex-direction:column;gap:2px;border-radius:8px;padding:2px 4px}
.tp-check-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.04))}
.tp-check-row[data-drop=before]{box-shadow:inset 0 2px 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-check-row[data-drop=after]{box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-drag-handle{display:inline-flex;flex:none;align-items:center;justify-content:center;width:18px;height:20px;color:var(--dsw-alias-label-tertiary,#818b98);cursor:grab}
.tp-proj-card:hover .tp-drag-handle{display:inline-flex}.tp-proj-card .tp-drag-handle{display:none}
.tp-drag-handle:hover{color:var(--dsw-alias-label-primary,#1f2328)}
.tp-drag-handle:active{cursor:grabbing}
.tp-check-row{display:flex;align-items:flex-start;gap:8px;min-height:30px}
.tp-check-box{margin-top:4px;flex:none;width:18px;height:18px;border:1.5px solid var(--dsw-alias-label-tertiary,#818b98);border-radius:5px;background:transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;color:#fff;padding:0}
.tp-check-box[data-done]{border-color:var(--dsw-alias-state-success-primary,#2da44e);background:var(--dsw-alias-state-success-primary,#2da44e)}
.tp-check-box svg{width:12px;height:12px}
.tp-check-text-input{flex:1;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);font-family:inherit;font-size:14px;line-height:20px;padding:3px 4px;border-radius:4px;outline:none;resize:none;overflow:hidden;white-space:pre-wrap;word-break:break-word;box-sizing:border-box;min-height:26px}
.tp-check-text-input:focus{background:var(--dsw-alias-fill-l2,rgba(0,0,0,.05))}
.tp-check-text-input::placeholder{color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-check-item[data-done] .tp-check-text-input{color:var(--dsw-alias-label-tertiary,#818b98);text-decoration:line-through}
.tp-check-edit{flex:1;min-width:0;padding:5px 8px;border:1px solid var(--dsw-alias-brand-primary,#2f81f7);border-radius:8px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:14px;outline:none}
.tp-check-actions{display:none;align-items:center;gap:2px;flex:none;margin-top:2px}
.tp-check-item:hover .tp-check-actions{display:inline-flex}
.tp-check-btn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-tertiary,#818b98);cursor:pointer;padding:0}
.tp-check-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#1f2328)}
.tp-check-btn[data-danger]:hover{color:var(--dsw-alias-state-error-primary,#e5484d)}
.tp-check-children{margin-left:22px;padding-left:10px;border-left:1px solid var(--dsw-alias-border-l2,#d1d9e0);display:flex;flex-direction:column;gap:2px}
.tp-projdone{margin-top:14px;padding-top:10px;border-top:1px dashed var(--dsw-alias-border-l2,#d1d9e0)}
.tp-projdone-head{display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-projdone-row{display:flex;align-items:flex-start;gap:6px;padding:2px 0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-projdone-check{flex:none;width:14px;height:14px;margin-top:2px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2da44e) 16%,transparent);color:var(--dsw-alias-state-success-primary,#2da44e);font-size:10px;line-height:14px;text-align:center}
.tp-projdone-text{flex:1;min-width:0;word-break:break-word}
.tp-projdone-project{flex:none;font-size:11px;padding:0 6px;border-radius:999px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.06))}
.tp-check-empty{padding:24px 0;text-align:center;color:var(--dsw-alias-label-tertiary,#818b98);font-size:14px}

/* 项目卡片 */
.tp-proj-grid{display:flex;gap:16px;align-items:flex-start}
.tp-proj-col{flex:0 0 var(--tp-narrow,280px);min-width:0;display:flex;flex-direction:column;gap:16px}
.tp-proj-card{min-width:0;display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--dsw-alias-border-l2,#d1d9e0);border-radius:12px;background:var(--dsw-alias-bg-layer-2,transparent)}
.tp-proj-new{border-style:dashed;background:transparent}
.tp-proj-card[data-drop=before]{box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-proj-card[data-drop=after]{box-shadow:inset -2px 0 0 var(--dsw-alias-brand-primary,#2f81f7)}
.tp-proj-head{display:flex;align-items:flex-start;gap:8px;min-height:26px}
.tp-proj-actions{display:flex;align-items:center;gap:2px;flex:none}
.tp-proj-title{flex:1;min-width:0;font-size:15px;font-weight:600;line-height:20px;white-space:normal;overflow-wrap:anywhere}
.tp-proj-count{flex:none;font-size:12px;color:var(--dsw-alias-label-tertiary,#818b98);margin-top:3px}

/* 侧边栏月历缩略图 */
.tp-mini-cal{display:flex;flex-direction:column;gap:3px;align-items:stretch;width:100%;max-width:100%;box-sizing:border-box;padding:5px 2px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;text-align:left}
.tp-mini-cal:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.tp-mini-cal[data-active]{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2f81f7) 10%,transparent)}
.tp-mini-head{display:flex;justify-content:center;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#59636e)}
.tp-mini-week{display:grid;grid-template-columns:repeat(7,1fr);font-size:8px;color:var(--dsw-alias-label-tertiary,#818b98);text-align:center}
.tp-mini-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
.tp-mini-cell{display:flex;flex-direction:column;align-items:center;gap:2px;min-height:20px;padding:2px 0;border-radius:4px}
.tp-mini-cell:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.08))}
.tp-mini-cell[data-other]{visibility:hidden}
.tp-mini-num{font-size:11px;line-height:13px;color:var(--dsw-alias-label-primary,#1f2328)}
.tp-mini-cell[data-other]{opacity:.55}
.tp-mini-cell[data-today] .tp-mini-num{color:var(--dsw-alias-brand-primary,#2f81f7);font-weight:700}
.tp-mini-cell[data-selected]{outline:1px solid var(--dsw-alias-brand-primary,#2f81f7);outline-offset:-1px}
.tp-mini-dots{display:flex;gap:2px;min-height:4px}
.tp-mini-dot{width:10px;height:4px;border-radius:2px}
.tp-mini-more{font-size:7px;line-height:3px;color:var(--dsw-alias-label-tertiary,#818b98)}
.tp-mini-cal:not([data-wide]){align-items:center;gap:4px;padding:1px}
.tp-mini-rail-grid{display:grid;grid-template-columns:repeat(7,6px);gap:2px}
.tp-mini-rail-cell{width:6px;height:6px;border-radius:1px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.12));cursor:pointer}
.tp-mini-rail-cell[data-other]{opacity:.5}
.tp-mini-rail-cell[data-today]{outline:1px solid var(--dsw-alias-brand-primary,#2f81f7);outline-offset:1px}
.tp-mini-rail-cell[data-selected]{outline:1px solid var(--dsw-alias-label-primary,#1f2328);outline-offset:1px}
`

/** 安装共享样式表；返回 disposer（随 fiber 卸载删除）。 */
export function installStyles(): () => void {
  if (typeof document === 'undefined') return () => {}
  const tagId = '@dsh-external/dsh-task-planner/styles'
  if (document.querySelector(`style[data-plugin-css="${tagId}"]`) !== null) {
    return () => {
      document.querySelector(`style[data-plugin-css="${tagId}"]`)?.remove()
    }
  }
  const tag = document.createElement('style')
  tag.dataset.plugin = '@dsh-external/dsh-task-planner'
  tag.dataset.pluginCss = tagId
  tag.textContent = CSS
  document.head.appendChild(tag)
  return () => {
    tag.remove()
  }
}
