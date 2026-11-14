import type { VueWrapper } from '@vue/test-utils';

// Wrappers a test file mounted, so its afterEach can unmount whatever a test left mounted. Emptying
// document.body alone leaves a component's window and document listeners alive into the next test.
// (VTU's enableAutoUnmount would unmount a second time a wrapper the test already unmounted.)
const wrappers: VueWrapper[] = [];

export function tracked<T extends VueWrapper>(wrapper: T): T {
    wrappers.push(wrapper);
    return wrapper;
}

export function unmountTracked(): void {
    for (const wrapper of wrappers.splice(0)) if (wrapper.exists()) wrapper.unmount();
}
