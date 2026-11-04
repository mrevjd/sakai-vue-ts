# Sidebar Shell, Docs and Final Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the migration: put the layout shell on shadcn-vue's `Sidebar` with Sakai's behaviour and geometry, retire the SCSS layer and `sass`, rewrite the docs for the new stack, and pass the final gate over the whole branch.

**Architecture:** The menu's open state stays Sakai's single path string, now in a tested pure module. `useLayout()` loses the PrimeVue-era layout state; open state belongs to `SidebarProvider`, bound to the persisted `layoutConfig.sidebarOpen` in static and icon modes and to an unpersisted ref in overlay mode. The shell reproduces Sakai's numbers (a fixed 4rem topbar, a 20rem sidebar card inset 2rem, content from 24rem, the mobile drawer below 992px) with Tailwind classes, so the SCSS can go. Docs follow, then the spec's phase 9 gate.

**Tech Stack:** Vue 3.5, TypeScript 6 strict, shadcn-vue 2.8.2 `Sidebar` and `Collapsible` on Reka UI 2.10.4, Tailwind 4.3 with `tw-animate-css`, Vitest 4.1 with jsdom, Bun.

**Spec:** `docs/superpowers/specs/2026-09-12-shadcn-vue-migration-design.md`, sections 5.5, 5.9, 5.10, 5.11 (Documentation, AppFooter), 5.13 and phases 7 to 9. The user's binding rule for the whole migration: "This is a one for one replacement so there should be no gaps" (2026-10-12). Where the spec's shadcn defaults and Sakai's behaviour differ, Sakai's behaviour on `main` wins, except where the spec explicitly adds something (the icon rail mode, the persisted `sidebarOpen`).

**Runs after:** Plan 4b (`docs/superpowers/plans/2026-10-12-shadcn-migration-plan-4b-parity-gaps.md`). Plan 4b's audit group B (layout) findings are requirements for Task 3 here; its group H findings for `Documentation.vue` are requirements for Task 6.

## Global Constraints

- Parity reference: `git show main:<path>`, and PrimeVue 4.5.5 source at `/home/evan/.claude/jobs/b0bbb9a0/tmp/primevue-ref/`.
- No gap is accepted or waived by an implementer, a reviewer or the controller; one that cannot be closed goes to the user as a question.
- Bun only: `bun run test <path>`, `bun run type-check`, `bun run lint`, `bun run build`, `bunx prettier --check <files>`, `bun install`. Never npm, npx, yarn, bare `bun test`, bare `bun build` or `bun remove`.
- No new dependency. The one package declared in this plan, `@internationalized/date`, is already installed and listed in spec 5.13 as "added by hand".
- Vendored files under `src/components/ui` change only where this plan says, each change with a comment giving the reason.
- Tests select by `data-slot`, ARIA attributes or role; never weaken or skip a test.
- `<script setup lang="ts">`; comments say why; no em dashes anywhere; no AI attribution on commits; stage files by name; never stage `.superpowers/`.
- Breakpoints in this theme: `sm` 576px, `md` 768px, `lg` 992px, `xl` 1200px, `xxl` 1920px (`src/assets/tailwind.css:8-13`). The root font size is 14px, so `1rem` is 14px.

## Review Focus

- A stored config from before this plan (`menuMode: 'static'`, no `sidebarOpen`) must load with the sidebar open, not closed and not throwing. Pinned in Task 3.
- Overlay mode after a reload: the sidebar starts closed, as in Sakai, even if `sidebarOpen` was true in storage. Pinned in Task 3 by construction (overlay never reads `sidebarOpen`) and in the browser checklist.
- Closing a submenu whose child submenu is open: Sakai's prefix match keeps the parent open on the first click and closes it on the second. The port must do the same, not "fix" it silently. Pinned in Task 1.
- A window between 768px and 991px: Sakai shows the mobile drawer there, while the vendored Sidebar would show the desktop one. Pinned by the Task 2 breakpoint edit and the browser checklist.
- The landing and auth pages render the configurator outside `SidebarProvider`; switching menu mode there must not throw. Pinned in Task 3 (the configurator writes `layoutConfig` only).

---

### Task 1: Sakai's menu path logic as a tested module

On `main`, `src/layout/AppMenuItem.vue` keeps the whole menu's open state in one string, `layoutState.activePath`. An item with a `path` is open when `activePath.startsWith(fullPath)`, where `fullPath` is the parent's full path plus the item's own `path`. Clicking an open item sets `activePath = activePath.replace(item.path, '')`; clicking a closed one sets `activePath = fullPath`, which closes every submenu outside that branch. A route change resets `activePath` to `null` on desktop and to the route path on mobile (`main:src/layout/AppSidebar.vue`).

**Files:**

- Create: `src/layout/menuPath.ts`
- Test: `src/layout/menuPath.test.ts`

**Interfaces:**

- Produces:
    - `joinPath(parentPath: string | null | undefined, path: string | undefined): string | null`
    - `isPathOpen(activePath: string | null, fullPath: string | null): boolean`
    - `togglePath(activePath: string | null, path: string, fullPath: string): string`
    - `MENU_PATH_KEY: InjectionKey<Ref<string | null>>`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { isPathOpen, joinPath, togglePath } from './menuPath';

describe('menu path', () => {
    it('joins an item path under its parent and leaves pathless items without one', () => {
        expect(joinPath('/pages', '/auth')).toBe('/pages/auth');
        expect(joinPath(null, '/pages')).toBe('/pages');
        expect(joinPath('/pages', undefined)).toBeNull();
    });

    it('opens a branch and its ancestors, nothing else', () => {
        const active = togglePath(null, '/auth', '/pages/auth');
        expect(active).toBe('/pages/auth');
        expect(isPathOpen(active, '/pages/auth')).toBe(true);
        expect(isPathOpen(active, '/pages')).toBe(true);
        expect(isPathOpen(active, '/hierarchy/submenu_1')).toBe(false);
    });

    it('closes the other branch when a submenu elsewhere opens', () => {
        const active = togglePath('/pages/auth', '/submenu_1', '/hierarchy/submenu_1');
        expect(isPathOpen(active, '/hierarchy/submenu_1')).toBe(true);
        expect(isPathOpen(active, '/pages/auth')).toBe(false);
    });

    it('closes an open submenu by removing its own segment', () => {
        const active = togglePath('/hierarchy/submenu_1', '/submenu_1', '/hierarchy/submenu_1');
        expect(active).toBe('/hierarchy');
        expect(isPathOpen(active, '/hierarchy/submenu_1')).toBe(false);
    });

    // Sakai's own quirk, kept for parity: with Submenu 1.1 open, the first click on Submenu 1 leaves
    // '/hierarchy/submenu_1_1', which still starts with '/hierarchy/submenu_1', so Submenu 1 stays open
    // and only 1.1 closes. A second click closes it.
    it('keeps a parent open on the first click while its child submenu is open, as Sakai does', () => {
        const first = togglePath('/hierarchy/submenu_1/submenu_1_1', '/submenu_1', '/hierarchy/submenu_1');
        expect(first).toBe('/hierarchy/submenu_1_1');
        expect(isPathOpen(first, '/hierarchy/submenu_1')).toBe(true);
        expect(isPathOpen(first, '/hierarchy/submenu_1/submenu_1_1')).toBe(false);
        const second = togglePath(first, '/submenu_1', '/hierarchy/submenu_1');
        expect(isPathOpen(second, '/hierarchy/submenu_1')).toBe(false);
    });

    it('treats a null active path as everything closed', () => {
        expect(isPathOpen(null, '/pages')).toBe(false);
        expect(isPathOpen('/pages', null)).toBe(false);
    });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `bun run test src/layout/menuPath.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement**

```ts
import type { InjectionKey, Ref } from 'vue';

// Sakai keeps the whole menu's open state in one path string, so opening a submenu closes every submenu
// outside its branch. The string operations are Sakai's own (main:src/layout/AppMenuItem.vue), kept as
// they are, prefix-match quirk included.

export const MENU_PATH_KEY: InjectionKey<Ref<string | null>> = Symbol('menuPath');

export function joinPath(parentPath: string | null | undefined, path: string | undefined): string | null {
    if (!path) return null;
    return parentPath ? parentPath + path : path;
}

export function isPathOpen(activePath: string | null, fullPath: string | null): boolean {
    if (fullPath === null || activePath === null) return false;
    return activePath.startsWith(fullPath);
}

export function togglePath(activePath: string | null, path: string, fullPath: string): string {
    return isPathOpen(activePath, fullPath) ? (activePath ?? '').replace(path, '') : fullPath;
}
```

- [ ] **Step 4: Run it and commit**

Run: `bun run test src/layout/menuPath.test.ts`, `bunx prettier --check src/layout/menuPath.ts src/layout/menuPath.test.ts`
Expected: PASS.

```bash
git add src/layout/menuPath.ts src/layout/menuPath.test.ts
git commit -m "feat: keep Sakai's menu path logic in a tested module"
```

---

### Task 2: Vendored Sidebar edits for Sakai's breakpoint, widths and cookie

Three edits, each with a comment. Sakai switches to its mobile drawer at `max-width: 991px` (`main:src/assets/layout/_responsive.scss`); the vendored Sidebar uses 768px. Sakai's static sidebar is a 20rem card 2rem from the edge, and its mobile drawer is 20rem. The provider's state cookie has no `SameSite` or `Secure` (the Plan 4 security gate's snyk code note).

**Files:**

- Modify: `src/components/ui/sidebar/utils.ts`
- Modify: `src/components/ui/sidebar/SidebarProvider.vue`
- Modify: `src/components/ui/sidebar/Sidebar.vue`

- [ ] **Step 1: `utils.ts` widths**

```ts
// Sakai geometry: a 20rem menu card plus its 2rem inset from the window edge (the container pads it, see
// AppSidebar), and a 20rem mobile drawer.
export const SIDEBAR_WIDTH = '22rem';
export const SIDEBAR_WIDTH_MOBILE = '20rem';
```

- [ ] **Step 2: `SidebarProvider.vue` breakpoint and cookie**

```ts
// Sakai switches to its mobile drawer below its lg breakpoint (992px), not the registry's 768px.
const isMobile = useMediaQuery('(max-width: 991px)');
```

```ts
// SameSite keeps the state cookie off cross-site requests; Secure only on https so local http dev still works.
const secure = window.location.protocol === 'https:' ? '; Secure' : '';
document.cookie = `${SIDEBAR_COOKIE_NAME}=${open.value}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
```

- [ ] **Step 3: `Sidebar.vue` breakpoint**

The desktop branch's two `md:` breakpoint classes become `lg:`, so the desktop sidebar appears from the same width at which the provider stops being mobile: `class="group peer text-sidebar-foreground hidden lg:block"` and, in the container, `... h-svh w-(--sidebar-width) transition-[left,right,width] duration-200 ease-linear lg:flex`. Add above the outer div: `<!-- lg, not md: the desktop sidebar starts where SidebarProvider stops treating the window as mobile (992px). -->`.

- [ ] **Step 4: Verify and commit**

Run: `bun run type-check` (exit 0), `bunx prettier --check src/components/ui/sidebar/utils.ts src/components/ui/sidebar/SidebarProvider.vue src/components/ui/sidebar/Sidebar.vue`

```bash
git add src/components/ui/sidebar/utils.ts src/components/ui/sidebar/SidebarProvider.vue src/components/ui/sidebar/Sidebar.vue
git commit -m "fix: set the vendored Sidebar to Sakai's breakpoint and widths and harden its cookie"
```

---

### Task 3: Layout config, `useLayout()` and the shell on `SidebarProvider`

Part A changes the layout config and `useLayout()`; Part B rewrites the shell that calls it. They are one task and one commit, because removing the old `useLayout()` members breaks the shell until it is rewritten.

#### Part A: Layout config and `useLayout()`

Spec 5.5: the fields become `preset`, `primary`, `surface`, `darkTheme`, `menuMode`, `sidebarOpen`, and `layoutState`, `isDesktop`, `toggleMenu`, `hideMobileMenu`, `changeMenuMode`, `toggleConfigSidebar` and `hasOpenOverlay` go. Spec 5.9 adds a third menu mode, the icon rail.

**Ruling recorded here:** the stored mode values stay `'static'` and `'overlay'`, plus `'icon'`, rather than the spec's `'offcanvas'`. The behaviour is the same, `AppSidebar` maps `static` and `overlay` to `collapsible="offcanvas"`, and every config saved before this plan keeps working without a migration.

**Files:**

- Modify: `src/utils/layoutConfig.ts`
- Modify: `src/layout/composables/layout.ts`
- Test: `src/utils/layoutConfig.test.ts`

**Interfaces:**

- Produces: `type MenuMode = 'static' | 'overlay' | 'icon'`; `LayoutConfig.sidebarOpen: boolean` (default `true`); `useLayout()` returns `{ layoutConfig, isDarkTheme, toggleDarkMode, setMenuMode }` where `setMenuMode(mode: MenuMode): void`.

- [ ] **Step 1: Write the failing tests**

Append inside `describe('parseLayoutConfig', ...)` in `src/utils/layoutConfig.test.ts`:

```ts
it('accepts the icon rail menu mode', () => {
    expect(parseLayoutConfig(JSON.stringify({ menuMode: 'icon' })).menuMode).toBe('icon');
});

it('defaults sidebarOpen to true, including for a config saved before the field existed', () => {
    expect(parseLayoutConfig(null).sidebarOpen).toBe(true);
    expect(parseLayoutConfig(JSON.stringify({ menuMode: 'static', darkTheme: true })).sidebarOpen).toBe(true);
});

it('keeps a stored sidebarOpen and rejects a non-boolean one', () => {
    expect(parseLayoutConfig(JSON.stringify({ sidebarOpen: false })).sidebarOpen).toBe(false);
    expect(parseLayoutConfig(JSON.stringify({ sidebarOpen: 'no' })).sidebarOpen).toBe(true);
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `bun run test src/utils/layoutConfig.test.ts`
Expected: three failures (`icon` falls back to `static`; `sidebarOpen` is undefined).

- [ ] **Step 3: Implement `layoutConfig.ts`**

```ts
export type MenuMode = 'static' | 'overlay' | 'icon';

export interface LayoutConfig {
    preset: PresetName;
    primary: string;
    surface: string | null;
    darkTheme: boolean;
    menuMode: MenuMode;
    // Static and icon modes persist whether the sidebar is open; overlay always starts closed, as in Sakai.
    sidebarOpen: boolean;
}

export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
    preset: DEFAULT_PRESET,
    primary: DEFAULT_PRIMARY,
    surface: null,
    darkTheme: false,
    menuMode: 'static',
    sidebarOpen: true
};

const MENU_MODES: MenuMode[] = ['static', 'overlay', 'icon'];
```

and in the returned object of `parseLayoutConfig`, after `menuMode`:

```ts
sidebarOpen: typeof source.sidebarOpen === 'boolean' ? source.sidebarOpen : defaults.sidebarOpen;
```

- [ ] **Step 4: Implement `layout.ts`**

Delete `LayoutState`, the `layoutState` reactive, `MenuModeChangeEvent`, `isDesktop`, `toggleMenu`, `toggleConfigSidebar`, `hideMobileMenu`, `changeMenuMode` and `hasOpenOverlay`. Keep storage, the persist watcher, the theme watcher, `toggleDarkMode` and the `onMounted` class sync. The new interface and the added function:

```ts
interface UseLayout {
    layoutConfig: LayoutConfig;
    isDarkTheme: ComputedRef<boolean>;
    toggleDarkMode: () => void;
    setMenuMode: (mode: MenuMode) => void;
}
```

```ts
// Sakai's changeMenuMode showed the static sidebar again; the icon rail starts as a rail. Overlay keeps its own
// unpersisted open state in AppLayout, so sidebarOpen does not apply to it.
const setMenuMode = (mode: MenuMode) => {
    layoutConfig.menuMode = mode;
    layoutConfig.sidebarOpen = mode !== 'icon';
};
```

and `return { layoutConfig, isDarkTheme, toggleDarkMode, setMenuMode };`.

The callers of the deleted functions (`AppLayout`, `AppSidebar`, `AppMenuItem`, `AppTopbar`, `AppConfigurator`) are rewritten in Part B, so `bun run type-check` fails until Part B is done. Run only the unit tests now; the task commits once, at the end of Part B.

- [ ] **Step 5: Run the unit tests**

Run: `bun run test src/utils/layoutConfig.test.ts src/layout`
Expected: PASS.

#### Part B: The shell

Rewrites `AppLayout`, `AppSidebar`, `AppMenu`, `AppMenuItem`, `AppTopbar`, `AppFooter` and `AppConfigurator` on the shadcn Sidebar, with Tailwind classes that reproduce `main`'s SCSS (`_topbar.scss`, `_menu.scss`, `_main.scss`, `_footer.scss`, `_responsive.scss`), and commits together with Part A. Plan 4b's group B audit rows are requirements for this task; read `.superpowers/sdd/2026-10-12-shadcn-migration-plan-4b-parity-gaps/parity-gaps.md` first and close each layout row here.

Sakai behaviour to keep, all from `main`:

| Behaviour                                                                                                                                                                                                                                       | Source on `main`                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Fixed full-width 4rem topbar, `bg-card`, 2rem side padding, above the sidebar (z 997)                                                                                                                                                           | `_topbar.scss:3-16`                                |
| Static mode: a 20rem card 2rem from the left, from 6rem down to 2rem above the bottom, radius, `--surface-overlay` background, `0.5rem 1.5rem` padding, no shadow; content from 24rem; the menu button hides and shows it                       | `_menu.scss:3-18`, `_responsive.scss:43-61`        |
| Overlay mode: hidden at first; slides over the content from the left edge, full height, square left corners, a right border and the three-layer shadow; content is not pushed; closes on a click outside, on navigation, and on a leaf click    | `_responsive.scss:11-41`, `AppSidebar.vue`         |
| Below 992px: a drawer with a dimmed mask; closes on mask click, navigation and leaf click                                                                                                                                                       | `_responsive.scss:65-110`                          |
| Root groups: uppercase bold label, 0.857rem, 0.75rem vertical margin, always expanded, never a link                                                                                                                                             | `_menu.scss:20-37`                                 |
| Items: 0.75rem 1rem padding, radius, hover `--surface-hover`, icon 0.5rem before the label; the active route bold in the primary colour, no background                                                                                          | `_menu.scss:56-87`                                 |
| Nested indent: depth 2 at 1rem, then 2rem, 2.5rem, 3rem, 3.5rem, 4rem                                                                                                                                                                           | `_menu.scss:94-121`                                |
| Submenu toggle chevron at the far right, rotated 180 degrees when open                                                                                                                                                                          | `_menu.scss:38-52, 79-82`                          |
| One open branch at a time through the path string; reset on navigation (Task 1)                                                                                                                                                                 | `AppMenuItem.vue`, `AppSidebar.vue`                |
| Topbar actions: 2.5rem round buttons, 1.25rem icons, hover `--surface-hover`; the palette button stays primary on hover; labels hidden on desktop                                                                                               | `_topbar.scss:38-72`                               |
| Below 992px the actions collapse into a panel under a "More" button: absolute, right 2rem, top 4rem, min width 15rem, popover background, border, radius, shadow, 1rem padding, column of full-width buttons with 1rem icons and visible labels | `_topbar.scss:94-160`                              |
| The notification dot is a `span` inside the action, so like the labels it is hidden on desktop and shown in the mobile panel, positioned against the panel                                                                                      | `main:AppTopbar.vue:116-118`, `_topbar.scss:64-67` |
| Footer: centred, 1rem vertical padding, 0.5rem gap, top border                                                                                                                                                                                  | `_footer.scss`                                     |
| Main area: `2rem` bottom padding; at 1960px and wider, 1504px wide and centred                                                                                                                                                                  | `_main.scss`, `_responsive.scss:1-7`               |

**Files:**

- Modify: `src/layout/AppLayout.vue`, `src/layout/AppSidebar.vue`, `src/layout/AppMenu.vue` (template and script header only; the model is unchanged), `src/layout/AppMenuItem.vue`, `src/layout/AppTopbar.vue`, `src/layout/AppFooter.vue`, `src/layout/AppConfigurator.vue`
- Commit with: Part A's `src/utils/layoutConfig.ts`, `src/utils/layoutConfig.test.ts`, `src/layout/composables/layout.ts`

**Interfaces:**

- Consumes: Part A's `useLayout()` and `LayoutConfig`; Task 1's `joinPath`, `isPathOpen`, `togglePath`, `MENU_PATH_KEY`; the vendored `SidebarProvider`, `Sidebar`, `SidebarContent`, `SidebarGroup`, `SidebarGroupLabel`, `SidebarMenu`, `SidebarMenuItem`, `SidebarMenuButton`, `SidebarInset`, `useSidebar` from `@/components/ui/sidebar` and `Collapsible`, `CollapsibleContent` from `@/components/ui/collapsible`.
- `MenuItem` stays exported from `AppMenuItem.vue` with the same fields.

- [ ] **Step 1: `AppLayout.vue`**

```vue
<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
    import { useLayout } from '@/layout/composables/layout';
    import { cn } from '@/lib/utils';
    import AppFooter from './AppFooter.vue';
    import AppSidebar from './AppSidebar.vue';
    import AppTopbar from './AppTopbar.vue';

    const { layoutConfig } = useLayout();

    // Overlay's open state is never persisted: Sakai's overlay menu always starts hidden.
    const overlayOpen = ref(false);
    watch(
        () => layoutConfig.menuMode,
        () => {
            overlayOpen.value = false;
        }
    );

    const open = computed(() => (layoutConfig.menuMode === 'overlay' ? overlayOpen.value : layoutConfig.sidebarOpen));

    function setOpen(value: boolean): void {
        if (layoutConfig.menuMode === 'overlay') overlayOpen.value = value;
        else layoutConfig.sidebarOpen = value;
    }
</script>

<template>
    <!-- Overlay slides over the content, so its gap takes no width; the other modes push the content as Sakai's static menu did. -->
    <SidebarProvider :open="open" :class="cn(layoutConfig.menuMode === 'overlay' && '[&_[data-slot=sidebar-gap]]:w-0!')" @update:open="setOpen">
        <AppTopbar />
        <AppSidebar />
        <SidebarInset class="min-h-svh justify-between px-8 pt-24" data-slot="layout-main-container">
            <div class="flex-auto pb-8 min-[1960px]:mx-auto min-[1960px]:w-[1504px]" data-slot="layout-main">
                <router-view />
            </div>
            <AppFooter />
        </SidebarInset>
    </SidebarProvider>
</template>
```

- [ ] **Step 2: `AppSidebar.vue`**

```vue
<script setup lang="ts">
    import { onClickOutside } from '@vueuse/core';
    import { computed, ref } from 'vue';
    import { Sidebar, SidebarContent, useSidebar } from '@/components/ui/sidebar';
    import { useLayout } from '@/layout/composables/layout';
    import { cn } from '@/lib/utils';
    import AppMenu from './AppMenu.vue';

    const { layoutConfig } = useLayout();
    const { open, setOpen, isMobile } = useSidebar();

    const collapsible = computed(() => (layoutConfig.menuMode === 'icon' ? 'icon' : 'offcanvas'));

    // Sakai's static card: 2rem from the left edge, from 6rem (below the 4rem topbar) to 2rem above the bottom.
    // The vendored floating padding is replaced by that inset; the icon rail keeps a small symmetric pad.
    const staticClass = 'lg:top-24 lg:h-[calc(100svh-8rem)] p-0 pl-8 group-data-[collapsible=icon]:px-2';
    // Sakai's overlay: from the very edge, full height, square left corners, right border and its shadow.
    const overlayClass =
        'lg:top-0 lg:z-[999] lg:h-svh p-0 [&>[data-slot=sidebar-inner]]:rounded-l-none [&>[data-slot=sidebar-inner]]:border-r [&>[data-slot=sidebar-inner]]:border-border [&>[data-slot=sidebar-inner]]:shadow-[0px_3px_5px_rgba(0,0,0,0.02),0px_0px_2px_rgba(0,0,0,0.05),0px_1px_4px_rgba(0,0,0,0.08)]';

    // Overlay closes on a click outside it, as Sakai's outside-click listener did; the topbar button toggles it itself.
    const container = ref<HTMLElement | null>(null);
    onClickOutside(
        container,
        () => {
            if (layoutConfig.menuMode === 'overlay' && open.value && !isMobile.value) setOpen(false);
        },
        { ignore: ['[data-slot=layout-menu-button]'] }
    );
</script>

<template>
    <div ref="container">
        <Sidebar
            variant="floating"
            :collapsible="collapsible"
            :class="
                cn(
                    layoutConfig.menuMode === 'overlay' ? overlayClass : staticClass,
                    '[&>[data-slot=sidebar-inner]]:bg-popover [&>[data-slot=sidebar-inner]]:shadow-none [&>[data-slot=sidebar-inner]]:ring-0 [&>[data-slot=sidebar-inner]]:rounded-(--radius)'
                )
            "
        >
            <SidebarContent class="px-6 py-2 group-data-[collapsible=icon]:px-0 select-none" data-slot="layout-sidebar">
                <AppMenu />
            </SidebarContent>
        </Sidebar>
    </div>
</template>
```

Note for the implementer: the `:class` on `Sidebar` lands on the vendored container (`sidebar-container`), whose child is the inner card (`data-slot=sidebar-inner`), which is why the inner overrides use `[&>[data-slot=sidebar-inner]]`. Check the built CSS that `rounded-(--radius)` overrides the vendored `group-data-[variant=floating]:rounded-lg`, and that the overlay's `rounded-l-none` follows it; if tailwind-merge drops one, order them so the overlay square corners win, and say what you did.

- [ ] **Step 3: `AppMenu.vue`**

Keep the model and the imports. Replace `import AppMenuItem, { type MenuItem } from './AppMenuItem.vue';` and the template:

```ts
import { provide, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useSidebar } from '@/components/ui/sidebar';
import { useLayout } from '@/layout/composables/layout';
import { MENU_PATH_KEY } from '@/layout/menuPath';
import AppMenuItem, { type MenuItem } from './AppMenuItem.vue';
```

(merge the `vue` import with the existing `ref` import), and after the model:

```ts
// One open-branch path for the whole menu (Sakai's layoutState.activePath). Navigation resets it: closed on
// desktop, the route path on mobile, and it closes the overlay and mobile menus, exactly as Sakai's AppSidebar
// route watcher did.
const activePath = ref<string | null>(null);
provide(MENU_PATH_KEY, activePath);

const route = useRoute();
const { layoutConfig } = useLayout();
const { isMobile, setOpen, setOpenMobile } = useSidebar();
watch(
    () => route.path,
    (path) => {
        activePath.value = isMobile.value ? path : null;
        setOpenMobile(false);
        if (layoutConfig.menuMode === 'overlay') setOpen(false);
    },
    { immediate: true }
);
```

```vue
<template>
    <AppMenuItem v-for="item in model" :key="item.label" :item="item" />
</template>
```

The watcher writes the overlay's open state through `setOpen`, which `AppLayout` routes to its unpersisted ref in overlay mode, so the persisted `sidebarOpen` is untouched.

- [ ] **Step 4: `AppMenuItem.vue`**

```vue
<script setup lang="ts">
    import { computed, inject, ref, type Component } from 'vue';
    import { useRoute } from 'vue-router';
    import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
    import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar';
    import { IconAngleDown } from '@/components/icons';
    import { useLayout } from '@/layout/composables/layout';
    import { isPathOpen, joinPath, MENU_PATH_KEY, togglePath } from '@/layout/menuPath';
    import { cn } from '@/lib/utils';

    export interface MenuItem {
        label?: string;
        icon?: Component;
        to?: string;
        url?: string;
        target?: string;
        class?: string;
        path?: string;
        visible?: boolean;
        disabled?: boolean;
        items?: MenuItem[];
        command?: (event: { originalEvent: Event; item: MenuItem }) => void;
    }

    const props = withDefaults(defineProps<{ item: MenuItem; root?: boolean; parentPath?: string | null; depth?: number }>(), { root: true, parentPath: null, depth: 0 });

    // A standalone mount (a test, a story) gets its own path rather than crashing on a missing provider.
    const activePath = inject(MENU_PATH_KEY, ref<string | null>(null));
    const route = useRoute();
    const { isMobile, setOpen, setOpenMobile } = useSidebar();
    const { layoutConfig } = useLayout();

    const fullPath = computed(() => joinPath(props.parentPath, props.item.path));
    const open = computed(() => Boolean(props.item.items) && isPathOpen(activePath.value, fullPath.value));
    const visible = computed(() => props.item.visible !== false);
    const isActiveRoute = computed(() => Boolean(props.item.to) && route.path === props.item.to);

    // Sakai indents nested anchors by margin: none at depths 0 and 1, then 1rem, 2rem, 2.5rem, 3rem, 3.5rem, 4rem.
    const INDENTS = ['', '', 'ml-4', 'ml-8', 'ml-10', 'ml-12', 'ml-14', 'ml-16'];
    const indent = computed(() => INDENTS[Math.min(props.depth, INDENTS.length - 1)]);

    // Sakai's item: 0.75rem 1rem, 1rem text, hover surface, the active route bold in the primary colour with no fill.
    const buttonClass = computed(() =>
        cn('h-auto px-4 py-3 text-base rounded-(--radius) text-sidebar-foreground [&_svg]:size-4 hover:bg-accent data-active:bg-transparent data-active:font-bold data-active:text-primary', indent.value, props.item.class)
    );

    function onClick(event: Event): void {
        if (props.item.disabled) {
            event.preventDefault();
            return;
        }
        props.item.command?.({ originalEvent: event, item: props.item });
        if (props.item.items && props.item.path && fullPath.value) {
            activePath.value = togglePath(activePath.value, props.item.path, fullPath.value);
            return;
        }
        // A leaf click closed Sakai's overlay and mobile menus.
        if (isMobile.value) setOpenMobile(false);
        else if (layoutConfig.menuMode === 'overlay') setOpen(false);
    }
</script>

<template>
    <SidebarGroup v-if="props.root && visible" class="p-0" data-slot="layout-menu-group">
        <SidebarGroupLabel class="my-3 h-auto px-0 text-[0.857rem] font-bold uppercase text-sidebar-foreground">{{ props.item.label }}</SidebarGroupLabel>
        <SidebarMenu>
            <AppMenuItem v-for="child in props.item.items ?? []" :key="`${child.label}_${child.to ?? child.path}`" :item="child" :root="false" :parent-path="fullPath" :depth="1" />
        </SidebarMenu>
    </SidebarGroup>

    <SidebarMenuItem v-else-if="visible" :data-active-branch="open || undefined">
        <SidebarMenuButton v-if="props.item.to && !props.item.items" as-child :is-active="isActiveRoute" :tooltip="props.item.label" :class="buttonClass">
            <router-link :to="props.item.to" :aria-disabled="props.item.disabled || undefined" @click="onClick">
                <component :is="props.item.icon" v-if="props.item.icon" />
                <span>{{ props.item.label }}</span>
            </router-link>
        </SidebarMenuButton>
        <SidebarMenuButton v-else as-child :tooltip="props.item.label" :class="buttonClass">
            <a :href="props.item.url" :target="props.item.target" :rel="props.item.target === '_blank' ? 'noopener noreferrer' : undefined" :aria-expanded="props.item.items ? open : undefined" tabindex="0" @click="onClick">
                <component :is="props.item.icon" v-if="props.item.icon" />
                <span>{{ props.item.label }}</span>
                <IconAngleDown v-if="props.item.items" :class="cn('ml-auto transition-transform', open && '-rotate-180')" />
            </a>
        </SidebarMenuButton>
        <Collapsible v-if="props.item.items" :open="open">
            <CollapsibleContent class="overflow-hidden data-open:animate-collapsible-down data-closed:animate-collapsible-up">
                <SidebarMenu>
                    <AppMenuItem v-for="child in props.item.items" :key="`${child.label}_${child.to ?? child.path}`" :item="child" :root="false" :parent-path="fullPath" :depth="props.depth + 1" />
                </SidebarMenu>
            </CollapsibleContent>
        </Collapsible>
    </SidebarMenuItem>
</template>
```

`AppMenuItem` refers to itself by file name, which Vue resolves for recursive SFCs.

- [ ] **Step 5: `AppTopbar.vue`**

Keep the script's imports, `profileMenuItems`, `mobileMenuOpen`, `actionsRef` and `onClickOutside`. Replace `const { toggleMenu, toggleDarkMode, isDarkTheme } = useLayout();` with:

```ts
import { useSidebar } from '@/components/ui/sidebar';

const { toggleDarkMode, isDarkTheme } = useLayout();
const { toggleSidebar } = useSidebar();

// Sakai's .layout-topbar-action, and the mobile panel's version of it below 992px.
const action = 'relative inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:size-5';
const panelAction = 'max-lg:flex max-lg:h-auto max-lg:w-full max-lg:justify-start max-lg:gap-2 max-lg:rounded-(--radius) max-lg:px-4 max-lg:py-2 max-lg:[&_svg]:size-4';
const label = 'hidden text-base font-medium max-lg:block';
```

Template: replace every `layout-*` class with the Tailwind equivalent, keeping the markup, the SVG logo, the aria attributes and the order:

```vue
<template>
    <div class="fixed inset-x-0 top-0 z-[997] flex h-16 items-center bg-card px-8" data-slot="layout-topbar">
        <div class="flex items-center lg:w-80">
            <button type="button" :class="[action, 'mr-2']" aria-label="Toggle menu" data-slot="layout-menu-button" @click="toggleSidebar">
                <IconBars />
            </button>
            <router-link to="/" class="inline-flex items-center gap-2 rounded-(--radius) text-2xl font-medium text-foreground focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:w-12">
                <!-- the existing <svg> logo, unchanged except fill="var(--primary-color)" becomes fill="var(--primary)" in all three places -->
                <span>SAKAI</span>
            </router-link>
        </div>

        <div ref="actionsRef" class="ml-auto flex gap-4">
            <div class="flex gap-4">
                <button type="button" :class="action" :aria-label="isDarkTheme ? 'Switch to light mode' : 'Switch to dark mode'" @click="toggleDarkMode">
                    <IconMoon v-if="isDarkTheme" />
                    <IconSun v-else />
                </button>
                <Popover>
                    <PopoverTrigger as-child>
                        <button type="button" :class="[action, 'bg-primary text-primary-foreground hover:bg-primary']" aria-label="Theme settings">
                            <IconPalette />
                        </button>
                    </PopoverTrigger>
                    <PopoverContent align="end" class="w-64 p-4">
                        <AppConfigurator />
                    </PopoverContent>
                </Popover>
            </div>

            <button type="button" :class="[action, 'lg:hidden']" aria-label="More actions" :aria-expanded="mobileMenuOpen" aria-controls="layout-topbar-menu" @click="mobileMenuOpen = !mobileMenuOpen">
                <IconEllipsisV />
            </button>

            <div
                id="layout-topbar-menu"
                :class="[
                    'max-lg:absolute max-lg:top-16 max-lg:right-8 max-lg:min-w-60 max-lg:rounded-(--radius) max-lg:border max-lg:border-border max-lg:bg-popover max-lg:p-4 max-lg:shadow-[0px_3px_5px_rgba(0,0,0,0.02),0px_0px_2px_rgba(0,0,0,0.05),0px_1px_4px_rgba(0,0,0,0.08)] lg:block',
                    { hidden: !mobileMenuOpen }
                ]"
            >
                <div class="flex gap-4 max-lg:flex-col max-lg:gap-2">
                    <button type="button" :class="[action, panelAction]">
                        <IconCalendar />
                        <span :class="label">Calendar</span>
                    </button>
                    <button type="button" :class="[action, panelAction]">
                        <IconInbox />
                        <span :class="label">Messages</span>
                    </button>
                    <button type="button" :class="[action, panelAction, 'max-lg:static']">
                        <!-- On main this dot is a span that Sakai's label rule hides on desktop; below 992px it sits against the panel. -->
                        <span class="absolute top-2 right-2.5 hidden size-2 rounded-full bg-red-500 max-lg:block"></span>
                        <IconBell />
                        <span :class="label">Notifications</span>
                    </button>
                    <DropdownMenu>
                        <DropdownMenuTrigger as-child>
                            <button type="button" :class="[action, panelAction]">
                                <IconUser />
                                <span :class="label">Profile</span>
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" class="min-w-40">
                            <DropdownMenuItem v-for="item in profileMenuItems" :key="item.label">
                                <component :is="item.icon" class="size-4" />
                                {{ item.label }}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </div>
    </div>
</template>
```

The notification button carries `max-lg:static` so the dot positions against the panel (the panel is the nearest positioned ancestor), as on `main`; on desktop the dot is hidden, as on `main`. If Plan 4b's audit recorded a different finding for this dot (for example a missing click handler), close that row here too.

- [ ] **Step 6: `AppFooter.vue`**

```vue
<template>
    <div class="flex items-center justify-center gap-2 border-t border-border py-4" data-slot="layout-footer">
        SAKAI Vue TS on
        <a href="https://github.com/mrevjd/sakai-vue-ts" target="_blank" rel="noopener noreferrer" class="text-primary font-bold hover:underline">GitHub</a>
    </div>
</template>
```

- [ ] **Step 7: `AppConfigurator.vue`**

```ts
const { layoutConfig, isDarkTheme, setMenuMode } = useLayout();

// Spec 5.9's labels; "Icon rail" is the shadcn Sidebar's icon mode, added by the spec.
const menuModes: { label: string; value: MenuMode }[] = [
    { label: 'Static', value: 'static' },
    { label: 'Overlay', value: 'overlay' },
    { label: 'Icon rail', value: 'icon' }
];
```

```ts
// The configurator also renders on the landing and auth pages, outside SidebarProvider, so it writes layoutConfig
// only and never calls useSidebar.
function onMenuMode(value: unknown): void {
    if (value === 'static' || value === 'overlay' || value === 'icon') setMenuMode(value);
}
```

- [ ] **Step 8: Verify**

Run: `bun run type-check` (exit 0), `bun run lint` (0 errors), `bun run test` (all pass), `bun run build` (exit 0), `bunx prettier --check src/layout src/utils/layoutConfig.ts src/utils/layoutConfig.test.ts`.

Then grep that nothing still uses the removed composable API or the shell's SCSS classes:

```bash
grep -rn "layoutState\|toggleMenu\|hideMobileMenu\|changeMenuMode\|isDesktop\|hasOpenOverlay\|toggleConfigSidebar" src
grep -rn "layout-wrapper\|layout-main\|layout-topbar\|layout-sidebar\|layout-menu\|layout-footer\|layout-mask\|layout-root-menuitem\|layout-submenu" src --include=*.vue
```

Expected: both empty.

- [ ] **Step 9: Commit (Parts A and B together)**

```bash
git add src/utils/layoutConfig.ts src/utils/layoutConfig.test.ts src/layout/composables/layout.ts src/layout/AppLayout.vue src/layout/AppSidebar.vue src/layout/AppMenu.vue src/layout/AppMenuItem.vue src/layout/AppTopbar.vue src/layout/AppFooter.vue src/layout/AppConfigurator.vue
git commit -m "feat: move the layout shell onto the shadcn Sidebar with Sakai's modes and geometry"
```

---

### Task 4: Retire the SCSS layer and `sass`

Spec 5.9: `src/assets/layout/` and `styles.scss` go; the base typography, the `.card` utility and `pre.app-code` move into `tailwind.css`; `flags.css` is imported from `main.ts`; `sass` and the `css.preprocessorOptions` block go. Five files still read the SCSS variables, which disappear with them: `var(--primary-color)` in `src/components/landing/FooterWidget.vue` and `TopbarWidget.vue`, `src/views/pages/NotFound.vue` and `src/views/pages/auth/Login.vue`, and `var(--surface-ground)` in `NotFound.vue:29` (`AppTopbar` was handled in Task 3).

**Files:**

- Modify: `src/assets/tailwind.css`, `src/main.ts`, `vite.config.ts`, `package.json`, `bun.lock`
- Modify: `src/components/landing/FooterWidget.vue`, `src/components/landing/TopbarWidget.vue`, `src/views/pages/NotFound.vue`, `src/views/pages/auth/Login.vue`
- Delete: `src/assets/styles.scss`, `src/assets/layout/` (whole directory), `src/assets/demo/demo.scss`, `src/assets/demo/code.scss`

- [ ] **Step 1: Repoint the variables**

In the four files: `var(--primary-color)` becomes `var(--primary)`, and in `NotFound.vue` `var(--surface-ground)` becomes `var(--background)`. Then:

```bash
grep -rn "var(--primary-color\|var(--primary-contrast-color\|var(--text-color\|var(--surface-\|var(--content-border-radius\|var(--code-\|var(--maskbg\|var(--focus-ring\|--layout-section-transition\|--element-transition" src --include=*.vue --include=*.ts --include=*.css
```

Expected: empty once Step 2 lands (the code tokens move into `tailwind.css` under new names below).

- [ ] **Step 2: Move the global rules into `tailwind.css`**

Replace the existing `@layer base { ... }` block with the one below, and add the `@layer components` block after it. Values come from `_core.scss`, `_typography.scss`, `_utils.scss`, `demo/code.scss` and `variables/_light.scss` / `_dark.scss`; `_preloading.scss`'s `.preloader` is used nowhere (`grep -rn preloader src index.html` is empty), so it is not carried over; `_mixins.scss` has no output of its own.

```css
@layer base {
    * {
        @apply border-border outline-ring/50;
    }
    /* Sakai's root: every rem in the template assumes 14px. */
    html {
        height: 100%;
        font-size: 14px;
        line-height: 1.2;
    }
    body {
        @apply bg-background text-foreground font-sans;
        margin: 0;
        padding: 0;
        min-height: 100%;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
    }
    a {
        text-decoration: none;
    }
    h1,
    h2,
    h3,
    h4,
    h5,
    h6 {
        margin: 1.5rem 0 1rem 0;
        font-family: inherit;
        font-weight: 700;
        line-height: 1.5;
        color: var(--foreground);
    }
    h1:first-child,
    h2:first-child,
    h3:first-child,
    h4:first-child,
    h5:first-child,
    h6:first-child {
        margin-top: 0;
    }
    h1 {
        font-size: 2.5rem;
    }
    h2 {
        font-size: 2rem;
    }
    h3 {
        font-size: 1.75rem;
    }
    h4 {
        font-size: 1.5rem;
    }
    h5 {
        font-size: 1.25rem;
    }
    h6 {
        font-size: 1rem;
    }
    mark {
        background: #fff8e1;
        padding: 0.25rem 0.4rem;
        border-radius: var(--radius);
        font-family: monospace;
    }
    blockquote {
        margin: 1rem 0;
        padding: 0 2rem;
        border-left: 4px solid #90a4ae;
    }
    hr {
        border-top: solid var(--border);
        border-width: 1px 0 0 0;
        margin: 1rem 0;
    }
    p {
        margin: 0 0 1rem 0;
        line-height: 1.5;
    }
    p:last-child {
        margin-bottom: 0;
    }
}

/* Sakai's demo code block colours, fixed zinc in both modes as variables/_light.scss and _dark.scss had them. */
:root {
    --code-background: #18181b;
    --code-color: #e4e4e7;
}
:root.dark {
    --code-background: #27272a;
    --code-color: #f4f4f5;
}

@layer components {
    .card {
        background: var(--card);
        padding: 2rem;
        margin-bottom: 2rem;
        border-radius: var(--radius);
    }
    .card:last-child {
        margin-bottom: 0;
    }
    pre.app-code {
        background-color: var(--code-background);
        margin: 0 0 1rem 0;
        padding: 0;
        border-radius: var(--radius);
        overflow: auto;
    }
    pre.app-code code {
        color: var(--code-color);
        padding: 1rem;
        margin: 0;
        line-height: 1.5;
        display: block;
        /* main's 'semibold' was invalid and dropped, so the code inherited its weight. */
        font-weight: inherit;
        font-family: monaco, Consolas, monospace;
    }
    /* Sakai centred the landing page at 1504px on very wide screens, as the main area is in AppLayout. */
    @media (min-width: 1960px) {
        .landing-wrapper {
            width: 1504px;
            margin-left: auto;
            margin-right: auto;
        }
    }
}
```

`code.scss` had `font-weight: semibold`, which is not a valid value, so browsers dropped it on `main` and the code inherited its weight; `inherit` reproduces that.

Before deleting the SCSS, grep for every class the SCSS defined that a template still uses, and carry over any that are used (expect none beyond `.card`, `pre.app-code`, `.landing-wrapper` and the shell classes Task 3 removed):

```bash
grep -rhoE "^\s*\.[a-z][a-z0-9-]*" src/assets/layout src/assets/demo/code.scss | sort -u
```

For each class printed, `grep -rn "<class>" src --include=*.vue`; any hit that is not one of the four above becomes a rule in `tailwind.css` here.

- [ ] **Step 3: `main.ts` and `vite.config.ts`**

`src/main.ts`:

```ts
import { createApp } from 'vue';
import App from './App.vue';
import router from './router';

import '@/assets/tailwind.css';
import '@/assets/demo/flags/flags.css';

const app = createApp(App);

app.use(router);
app.mount('#app');
```

`vite.config.ts`: delete the whole `css: { preprocessorOptions: { scss: { api: 'modern-compiler' } } },` block.

- [ ] **Step 4: Delete the SCSS and `sass`**

```bash
git rm -r src/assets/layout src/assets/styles.scss src/assets/demo/demo.scss src/assets/demo/code.scss
```

Remove the `"sass"` line from `package.json` `devDependencies` by hand, run `bun install`, and check `git diff package.json` shows only that line. Then `grep -c "\"sass\"" bun.lock` is 0 unless another package depends on it (if so, show which from `bun.lock`).

```bash
find src -name "*.scss"
grep -rn "lang=\"scss\"\|lang='scss'" src
```

Expected: both empty.

- [ ] **Step 5: Verify and commit**

Run: `bun run type-check`, `bun run lint`, `bun run test`, `bun run build`, and confirm in the built CSS (`dist/assets/*.css`) that `.card`, `pre.app-code` and `html{font-size:14px` are present.

```bash
git add src/assets/tailwind.css src/main.ts vite.config.ts package.json bun.lock src/components/landing/FooterWidget.vue src/components/landing/TopbarWidget.vue src/views/pages/NotFound.vue src/views/pages/auth/Login.vue
git commit -m "chore: retire the Sakai SCSS layer and sass, moving its global rules into tailwind.css"
```

---

### Task 5: Declare `@internationalized/date`

Spec 5.13 lists it as "added by hand"; `src/components/DatePicker.vue:2` and the vendored `src/components/ui/calendar/Calendar.vue:5` import it, and knip reports it unlisted. It is installed today only through `reka-ui`.

**Files:**

- Modify: `package.json`, `bun.lock`

- [ ] **Step 1: Pin the installed version**

Read the version from `node_modules/@internationalized/date/package.json`, add `"@internationalized/date": "<that exact version>"` to `dependencies` in alphabetical order by hand, run `bun install`, and confirm `git diff package.json` is that one line and `bun.lock` gains no new package (only the root dependency entry).

- [ ] **Step 2: Verify and commit**

Run: `bunx knip` (no longer lists `@internationalized/date` as unlisted), `bun run type-check`, `bun run build`.

```bash
git add package.json bun.lock
git commit -m "chore: declare @internationalized/date, which DatePicker and Calendar import"
```

---

### Task 6: Docs for the new stack

Spec phase 8 and 5.11. Every path, command, constant and claim written into a doc is checked against the code before it is written, and anything that cannot be checked is cut (the user's standing rule). Plan 4b's group H audit rows for `Documentation.vue` are requirements here.

**Files:**

- Modify: `CLAUDE.md`, `README.md`, `.github/copilot-instructions.md`, `src/views/pages/Documentation.vue`

- [ ] **Step 1: `CLAUDE.md`**

Keep its structure (Commands, Rules that are not obvious from the code, Testing scope, Code style) and its brevity. Update:

- the opening line (already correct since Plan 4);
- the layout rule: `layoutConfig` fields are `preset`, `primary`, `surface`, `darkTheme`, `menuMode` (`static`, `overlay`, `icon`), `sidebarOpen`; open state lives in the shadcn `SidebarProvider`; the menu's open branch is the path string in `src/layout/menuPath.ts`;
- a rule for adding components: `bunx shadcn-vue@latest add <name>` into `src/components/ui/<name>/` (style `nova`, base `reka`, from `components.json`); vendored files are edited only with a comment saying why; local wrappers go in `src/components/`;
- the icons rule: every icon comes from `src/components/icons.ts`, named after the PrimeIcons glyph it replaced;
- the dark mode rule: the SCSS sentence goes (there is no SCSS);
- the testing scope: unchanged in substance, but it must name `src/layout/menuPath.ts` alongside the other tested logic.

- [ ] **Step 2: `README.md`**

Replace the PrimeVue framing with the shadcn-vue stack (Vue 3, TypeScript, Vite, Tailwind 4, shadcn-vue on Reka UI, TanStack Table, Bun). Keep every section the README has today, rewritten for the stack. Keep the link to the original Sakai (`https://github.com/primefaces/sakai-vue`) as provenance; remove the PrimeVue docs links. Every command must exist in `package.json`'s `scripts`.

- [ ] **Step 3: `.github/copilot-instructions.md`**

Bring it in line with the new `CLAUDE.md`: same stack, same rules, no PrimeVue instructions.

- [ ] **Step 4: `Documentation.vue`**

Keep the page's eight sections, in order, with the same headings (`Get Started`, `Structure`, `Menu`, `Layout Composable`, `Tailwind CSS`, `Rich Text Sanitization`, `Variables`, `Add Sakai-Vue to a Nuxt Project`), rewritten for the new stack:

- Get Started: `bun install`, `bun run dev`, the local URL Vite prints (`http://localhost:5173/`).
- Structure: the real tree (`src/components/ui` vendored, `src/components` local components and wrappers, `src/layout`, `src/views`, `src/service`, `src/utils`).
- Menu: the model in `src/layout/AppMenu.vue`, items with `label`, `icon` (a component from `src/components/icons.ts`), `to`, `url`, `target`, `items`, `path`.
- Layout Composable: `useLayout()` and its four members (Task 3), `layoutConfig` fields and localStorage key `layoutConfig`.
- Tailwind CSS: Tailwind 4 with the tokens in `src/assets/tailwind.css`, written at runtime by `applyTheme()`.
- Rich Text Sanitization: `sanitizeHtml()` from `src/utils/sanitize.ts` before any `v-html`, and the Form Layout demo.
- Variables: the shadcn tokens (`--primary`, `--background`, `--card`, ...) and the palette and preset pickers (`src/layout/palettes.ts`, `src/layout/presets.ts`).
- Nuxt: rewritten against shadcn-vue's Nuxt installation guide. Fetch `https://www.shadcn-vue.com/docs/installation/nuxt` at implementation time and write the steps it gives; if that URL does not resolve, find the guide from `https://www.shadcn-vue.com/docs/installation` and record the URL you used in the report.

Styling: `bg-highlight` and `rounded-border` (gone with tailwindcss-primeui) become `bg-accent` and `rounded-lg` (spec 5.11's table); `<i class="pi pi-arrow-right ...">` becomes `<IconArrowRight class="inline size-3.5 mr-1" />` imported from `@/components/icons` (check the export exists; `pi-arrow-right` maps to it in `icons.ts`). Code samples stay in `pre.app-code`.

- [ ] **Step 5: Verify and commit**

Run: `bun run type-check`, `bun run lint`, `bun run build`, `bunx prettier --check CLAUDE.md README.md .github/copilot-instructions.md src/views/pages/Documentation.vue`, then:

```bash
grep -rn -i "primevue\|primeicons\|primeflex\|tailwindcss-primeui\|auto-import" CLAUDE.md README.md .github/copilot-instructions.md src/views/pages/Documentation.vue
```

Expected: only provenance lines (the original Sakai link, a sentence saying the template was ported from PrimeVue). List each hit in the report.

```bash
git add CLAUDE.md README.md .github/copilot-instructions.md src/views/pages/Documentation.vue
git commit -m "docs: rewrite CLAUDE.md, the README and the Documentation page for the shadcn-vue stack"
```

---

### Task 7: Final gate, push and pull request

Spec phase 9, over the whole branch against `main`.

- [ ] **Step 1: Exit greps**

```bash
grep -rn "primevue\|primeuix\|primeicons\|tailwindcss-primeui" src | grep -v "primefaces.org/cdn"
find src -name "*.scss"
grep -n "sass\|primevue\|primeuix\|primeflex\|primeicons\|unplugin" package.json
grep -rn $'\xe2\x80\x94' src docs/superpowers/plans/2026-11-04-shadcn-migration-plan-5-shell-docs-gate.md CLAUDE.md README.md
```

Expected: the first prints only behaviour-parity comments (list each); the rest print nothing.

- [ ] **Step 2: Full verification**

Run and paste: `bun run type-check`, `bun run lint`, `bun run test`, `bun run build`, `bunx knip` (list what it reports under `src/`).

- [ ] **Step 3: Whole-branch review**

Dispatch the final whole-branch reviewer (sonnet, per the user's ruling for reviewers) over `main...HEAD`, one fix wave, one scoped re-review.

- [ ] **Step 4: Review gate**

Run `claude-review-suite:code-review` and `claude-review-suite:security-review` over `main...HEAD` (spec phase 9: the branch diff against main). Fix what they find before the push, re-run both over the fix commits, and report both passes.

- [ ] **Step 5: Push and open the pull request**

Check `git remote -v`, `git fetch origin`, and the ahead and behind counts against `origin/worktree-shadcn-vue-migration`; a non-fast-forward is a stop-and-ask. Push the working branch, never `main`. Open the pull request against `main` with `gh pr create`. The body lists what was added and removed (spec 5.13: "The PR body lists what was actually added"), the user's decisions, the browser checklist, and no AI attribution.

- [ ] **Step 6: Browser checklist**

No browser in this session. The checklist for the user: every route in light and dark mode, all three presets, at desktop (1280px), between 768px and 991px, and at mobile (390px); the three menu modes, including overlay after a reload and outside-click close; the Hierarchy submenus; the topbar's mobile panel and its notification dot; plus every "Could not check" item from Plans 4 and 4b.
