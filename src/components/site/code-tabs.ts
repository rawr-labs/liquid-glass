export function activateCodeTab(root: HTMLElement, selectedIndex: number): void {
	const tabs = Array.from(
		root.querySelectorAll<HTMLButtonElement>("[role='tab'][data-tab-index]"),
	);
	const selectedTab = tabs[selectedIndex];

	if (!selectedTab) {
		return;
	}

	const panels = Array.from(
		root.querySelectorAll<HTMLElement>("[role='tabpanel']"),
	);

	tabs.forEach((tab, index) => {
		tab.setAttribute("aria-selected", String(index === selectedIndex));
		tab.tabIndex = index === selectedIndex ? 0 : -1;
	});

	panels.forEach((panel, index) => {
		panel.hidden = index !== selectedIndex;
	});
}

export function handleCodeTabKeydown(event: KeyboardEvent): void {
	const target = event.target;

	if (!(target instanceof Element)) {
		return;
	}

	const selectedTab = target.closest<HTMLButtonElement>(
		"[data-code-tabs] [role='tab'][data-tab-index]",
	);
	const root = selectedTab?.closest<HTMLElement>("[data-code-tabs]");

	if (!selectedTab || !root) {
		return;
	}

	const tabs = Array.from(
		root.querySelectorAll<HTMLButtonElement>("[role='tab'][data-tab-index]"),
	);
	const currentIndex = tabs.indexOf(selectedTab);

	if (currentIndex < 0 || tabs.length === 0) {
		return;
	}

	let nextIndex: number;

	switch (event.key) {
		case "ArrowRight":
			nextIndex = (currentIndex + 1) % tabs.length;
			break;
		case "ArrowLeft":
			nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
			break;
		case "Home":
			nextIndex = 0;
			break;
		case "End":
			nextIndex = tabs.length - 1;
			break;
		default:
			return;
	}

	event.preventDefault();
	activateCodeTab(root, nextIndex);
	tabs[nextIndex]?.focus();
}
