import { beforeEach, expect, it } from "vitest";
import { handleCodeTabKeydown } from "../code-tabs.js";

function createTabs(): HTMLButtonElement[] {
	document.body.innerHTML = `
		<div data-code-tabs="examples">
			<div role="tablist">
				<button id="tab-html" role="tab" data-tab-index="0" aria-selected="true" tabindex="0">HTML</button>
				<button id="tab-css" role="tab" data-tab-index="1" aria-selected="false" tabindex="-1">CSS</button>
				<button id="tab-react" role="tab" data-tab-index="2" aria-selected="false" tabindex="-1">React</button>
			</div>
			<pre id="panel-html" role="tabpanel">HTML code</pre>
			<pre id="panel-css" role="tabpanel" hidden>CSS code</pre>
			<pre id="panel-react" role="tabpanel" hidden>React code</pre>
		</div>
	`;

	return Array.from(document.querySelectorAll<HTMLButtonElement>("[role='tab']"));
}

function pressKey(tab: HTMLButtonElement, key: string): KeyboardEvent {
	const event = new KeyboardEvent("keydown", {
		key,
		bubbles: true,
		cancelable: true,
	});
	document.addEventListener("keydown", handleCodeTabKeydown);
	tab.dispatchEvent(event);
	document.removeEventListener("keydown", handleCodeTabKeydown);
	return event;
}

beforeEach(() => {
	document.body.replaceChildren();
});

it("moves focus and selects the next tab, wrapping at the end", () => {
	const tabs = createTabs();
	const event = pressKey(tabs[2]!, "ArrowRight");

	expect(event.defaultPrevented).toBe(true);
	expect(document.activeElement).toBe(tabs[0]);
	expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
	expect(tabs[0]?.tabIndex).toBe(0);
	expect(tabs[1]?.tabIndex).toBe(-1);
	expect(document.querySelector("#panel-html")?.hasAttribute("hidden")).toBe(false);
	expect(document.querySelector("#panel-react")?.hasAttribute("hidden")).toBe(true);
});

it("wraps left from the first tab and moves focus to the last", () => {
	const tabs = createTabs();
	pressKey(tabs[0]!, "ArrowLeft");

	expect(document.activeElement).toBe(tabs[2]);
	expect(tabs[2]?.getAttribute("aria-selected")).toBe("true");
	expect(document.querySelector("#panel-react")?.hasAttribute("hidden")).toBe(false);
});

it("uses Home and End to select the first and last tabs", () => {
	const tabs = createTabs();
	pressKey(tabs[1]!, "End");

	expect(document.activeElement).toBe(tabs[2]);
	expect(tabs[2]?.getAttribute("aria-selected")).toBe("true");

	pressKey(tabs[2]!, "Home");
	expect(document.activeElement).toBe(tabs[0]);
	expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
});
