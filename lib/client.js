/*
 * dsh-toolbox — browser half
 *
 * Composer 右侧的插件聚合入口：「工具箱」icon 按钮 + 官方 Menu 下拉。
 * 其他插件把工具注册进子槽位 `dsh-toolbox.menu`（list, session）即可入住：
 *
 *   ctx.slots.inject("dsh-toolbox.menu", () =>
 *     ctx.slots.register(
 *       { name: "dsh-toolbox.menu", id: "my-tool", order: 10, inject: () => ({ t }) },
 *       (props) => h("button", { className: "dtb-row", onClick: () => { props.close(); … } }, "…"),
 *     ),
 *   );
 *
 * 机制（照 /tmp/dsh-src 0.2.1-alpha.2 源码）：
 *   · 入口挂官方 list 槽位 conversation.input.right（ui-conversation InputBar.tsx:475），
 *     register 时声明 children: { "dsh-toolbox.menu": { kind: "list", scope: "session" } }，
 *     组件 props 即带 renderSlot(key, owner) —— owner 整体传给子槽位条目（close 就靠它）；
 *   · ctx.slots.inject(key, cb) 的语义（ui-renderer/registry.ts:209）：订阅该 key 的
 *     declarationEpoch，声明 live 才执行 cb 里的 register；本插件卸载 → 注入自动清理、
 *     重新挂载 → 重放。子 slot 名不必登记 SlotMap（那是编译期 union）。
 *   · 下拉用官方 primitives 的 Menu：open 受控、anchor 是按钮、portal:true 自带
 *     createPortal(list, document.body)（.portal z-index 1100）、外部点击/Esc → onClose。
 *
 * 设计纪律：入口按钮照官方 .add（28px 圆钮 + --dsw-* token）；.dtb-row 是给入住菜单行的
 * 基础行样式；全规则锚 .dtb-* 根类；只改本文件刷新即生效，新增 client 半边要重启。
 */
// 注意：这里**不能**加 window 顶层守卫。宿主 HMR（patchReload live / rev 变化）会
// invalidate 掉 factories 表再重新执行本 bundle；挂在 window 上的「已注册」布尔不
// 随之清除，第二次执行就会整体跳过 __ModuleLoader__.load —— bundle 执行了却没注册，
// 宿主报 `loaded without registering "dsh-toolbox"`（同款实测见 dsh-artifacts-tab，
// 2026-10-14 修复）。幂等性由宿主模块系统自己保证：arrive 开头 loadCache/factories
// 命中即 return，重复 register 抛明确的 duplicate factory registration（官方编译
// bundle 均无此守卫）。
window.__ModuleLoader__.load({
		id: "@jipika/dsh-toolbox",
		factory: (require) => {
			var module = { exports: {} };
			var exports = module.exports;
			Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

			const React = require("react");
			const h = React.createElement;
			const prim = require("@deepseek-ai/dsh-client-ui-primitives");
			const Menu = prim.Menu;
			const Tooltip = prim.Tooltip;
			const IconCordisPluginOutlineRegular = prim.IconCordisPluginOutlineRegular;
			const IconRefreshOutlineRegular = prim.IconRefreshOutlineRegular;

			const NS = "toolbox";
			const MENU_SLOT = "dsh-toolbox.menu";
			const ENTRY_SLOT = "conversation.input.right";

			const STRINGS = {
				zh: {
					title: "工具箱",
					empty: "还没有工具注册进来",
					reload: "重新加载界面",
					reloadHint: "整页刷新（⌘⇧R）：让所有插件的 client 代码按磁盘上的最新版本重新加载",
					comfy: "ComfyUI 面板",
				},
				en: {
					title: "Toolbox",
					empty: "No tools registered yet",
					reload: "Reload interface",
					reloadHint: "Full page reload (⌘⇧R): re-runs every plugin's client code from disk",
					comfy: "ComfyUI panel",
				},
			};

			function installStyle() {
				// 存在就覆写 textContent：HMR 热替换本模块时旧 <style> 还在，直接 return 会让
				// 改过的规则永远进不来（只能整页 reload，而 reload 又要赌插件全都能 activate）。
				let el = document.getElementById("dsh-toolbox-style");
				if (el === null) {
					el = document.createElement("style");
					el.id = "dsh-toolbox-style";
					document.head.appendChild(el);
				}
				el.textContent = [
					// 入口按钮：1:1 对齐官方 composer 控件（PermissionSelect / ModelSelect / AgentPresetComposerSeat）
					// 28×28、圆角 var(--dsw-radius-sm)、常态透明融入输入栏，hover / 展开态走 interactive-bg-hover。
					`.dtb-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);outline:none;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background 120ms ease,color 120ms ease,transform 160ms ease-out}`,
					`@media (hover: hover){.dtb-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}`,
					`.dtb-btn[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}`,
					`.dtb-btn:active{transform:scale(.97)}`,
					`.dtb-btn:focus-visible{box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}`,
					// 菜单体：min-width 走 listClassName；材质交给官方 Menu 的 MenuSurface（.material + macOS .backing）
					`.dtb-menu{min-width:168px;max-width:240px}`,
					// 入住菜单行的基础样式：1:1 对齐官方 Menu.module.css .item
					`.dtb-row{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;min-height:34px;padding:6px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);font-size:13px;line-height:20px;text-align:left;cursor:pointer;transition:background 120ms ease}`,
					`@media (hover: hover){.dtb-row:hover{background:var(--dsw-alias-interactive-bg-hover)}}`,
					`.dtb-row:active{transform:scale(.99)}`,
					`.dtb-row:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}`,
					`.dtb-empty{padding:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}`,
					`.dtb-sep{height:.5px;margin:3px 8px;background:var(--dsw-alias-border-l2);flex:none}`,
					`.dtb-row .dtb-rowIcon{display:inline-flex;flex:none;width:14px;height:14px;align-items:center;justify-content:center;color:var(--dsw-alias-menu-icon)}`,
					`@media (prefers-reduced-motion:reduce){.dtb-btn,.dtb-row{transition:none;transform:none}}`,
				].join("\n");
			}

			// slot 服务在 apply 里捕获（条目 props 不带 slots）
			let slots = null;

			function liveCount() {
				if (slots === null) return 0;
				try {
					// 注意：ctx.slots 服务包装只有 entries/subscribe/getVersion，
					// **没有 isLive**（那是 SlotCore 内部 API）——filter(isLive) 会把整个
					// liveCount 炸成 TypeError。entries() 本身就是活条目视图（dispose 时移除）。
					return slots.entries(MENU_SLOT).length;
				} catch {
					return 0;
				}
			}

			function ToolboxButton(props) {
				const { renderSlot } = props;
				const t = typeof props.t === "function" ? props.t : (k) => k;
				const [open, setOpen] = React.useState(false);
				// dsh-comfyui 的入口按钮藏在会话头里，窄屏会被标签条压住点不到 → 在工具箱里补一个。
				// 探测的是它的按钮（.dsc-trigger），装了才出这一行。
				const [hasComfy, setHasComfy] = React.useState(false);
				React.useEffect(() => {
					if (!open) return;
					setHasComfy(document.querySelector(".dsc-trigger") !== null);
				}, [open]);
				// 空态隐藏：订阅子槽位版本号；菜单打开期间不因条目消失而卸载 anchor
				const version = React.useSyncExternalStore(
					React.useCallback((cb) => (slots ? slots.subscribe(MENU_SLOT, cb) : () => {}), []),
					React.useCallback(() => (slots ? slots.getVersion(MENU_SLOT) : 0), []),
				);
				void version;
				const count = liveCount();

				const btn = h(
					"button",
					{
						type: "button",
						className: "dtb-btn",
						"aria-label": t("title"),
						"aria-haspopup": "menu",
						"aria-expanded": open ? "true" : "false",
						onClick: () => setOpen((v) => !v),
					},
					h(IconCordisPluginOutlineRegular, { size: 16 }),
				);
				const anchor = typeof Tooltip === "function"
					? h(Tooltip, { label: t("title"), side: "top", portal: true, disabled: open }, btn)
					: btn;

				return h(
					Menu,
					{
						open,
						anchor,
						side: "top",
						align: "end",
						portal: true,
						listClassName: "dtb-menu",
						onClose: () => setOpen(false),
					},
					h(
						React.Fragment,
						null,
						count > 0
							? renderSlot(MENU_SLOT, { close: () => setOpen(false) })
							: h("div", { className: "dtb-empty" }, t("empty")),
						hasComfy
							? h(
									"button",
									{
										type: "button",
										className: "dtb-row",
										onClick: () => {
											setOpen(false);
											setTimeout(() => {
												const el = document.querySelector(".dsc-trigger");
												if (el !== null) el.click();
											}, 150);
										},
									},
									h("span", null, t("comfy")),
								)
							: null,
							h("div", { className: "dtb-sep" }),
						// 整页刷新（不是重启应用）：宿主 client-hmr 只热替换单个 bundle，
						// 带顶层守卫的插件拿不到新代码，整页重载是唯一干净的兜底。
						h(
							"button",
							{
								type: "button",
								className: "dtb-row",
								title: t("reloadHint"),
								onClick: () => {
									setOpen(false);
									setTimeout(() => location.reload(), 0);
								},
							},
							h("span", { className: "dtb-rowIcon" }, h(IconRefreshOutlineRegular, { size: 14 })),
							h("span", null, t("reload")),
						),
					),
				);
			}

			function apply(ctx) {
				installStyle();
				ctx.effect(() => {
					const offZh = ctx.locale.register(NS, "zh", STRINGS.zh);
					const offEn = ctx.locale.register(NS, "en", STRINGS.en);
					return () => {
						if (typeof offZh === "function") offZh();
						if (typeof offEn === "function") offEn();
					};
				}, "dsh-toolbox: dictionaries");
				/* 全局重载快捷键：菜单行只挂在 conversation.input.right，设置页/归档页
				   没有 composer 就点不到。window 级 capture 阶段监听，任何界面都生效；
				   ⌘⇧R（浏览器里是硬刷新，Electron 宿主没绑，抢过来正好）。 */
				ctx.effect(() => {
					const onKeyDown = (event) => {
						const mod = event.metaKey || event.ctrlKey;
						if (!mod || !event.shiftKey) return;
						if (event.key !== "R" && event.key !== "r") return;
						if (event.altKey) return;
						event.preventDefault();
						event.stopPropagation();
						location.reload();
					};
					window.addEventListener("keydown", onKeyDown, true);
					return () => window.removeEventListener("keydown", onKeyDown, true);
				}, "dsh-toolbox: reload shortcut");
				const t = ctx.locale.bind(NS);
				slots = ctx.slots;
				try {
					ctx.slots.inject(ENTRY_SLOT, () =>
						ctx.slots.register(
							{
								name: ENTRY_SLOT,
								id: "dsh-toolbox",
								order: 45,
								label: () => t("title"),
								locale: NS,
								children: { [MENU_SLOT]: { kind: "list", scope: "session" } },
								inject: () => ({ t }),
							},
							ToolboxButton,
						),
					);
					console.log("[dsh-toolbox] mounted on conversation.input.right with child slot", MENU_SLOT);
				} catch (error) {
					console.error("[dsh-toolbox] slot inject failed", error);
				}
			}

			exports.name = "dsh-toolbox";
			exports.inject = ["slots", "locale"];
			exports.apply = apply;
			return module.exports;
		},
	});
