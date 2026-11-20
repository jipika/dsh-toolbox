# dsh-toolbox — Composer 工具箱

输入框右侧的插件聚合入口：一个 icon 按钮，点击展开官方 Menu 下拉，里面是各插件注册的工具行。

## 其他插件怎么入住（一行注册）

在你的 `lib/client.js` 的 `apply(ctx)` 里：

```js
ctx.slots.inject("dsh-toolbox.menu", () =>
  ctx.slots.register(
    { name: "dsh-toolbox.menu", id: "my-tool", order: 10, inject: () => ({ t }) },
    (props) => h("button", { className: "dtb-row", onClick: () => { props.close(); /* … */ } }, "我的工具"),
  ),
);
```

- `props.close()`：点击后关闭菜单（工具箱传进来的 ownerProps）。
- `order`：行排序，升序。
- 菜单行基础样式直接用 `.dtb-row`（flex 行、34px 高、hover 背景、焦点环）。
- 本插件未挂载时你的注册会静默等待（`ctx.slots.inject` 等声明 live 才执行），挂载后自动生效。

## 机制

- 入口挂官方 list 槽位 `conversation.input.right`（order 45），声明 children 子槽位 `dsh-toolbox.menu`（list, session）。
- 下拉用官方 `Menu`（primitives）：`portal:true`（body、z-index 1100）、`side:'top'`、`align:'end'`、外部点击/Esc 自动 `onClose`。
- 菜单为空时按钮隐藏（订阅槽位版本号）。
