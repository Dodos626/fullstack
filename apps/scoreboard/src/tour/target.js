// The first visible element marked data-tour="<name>", trying the names in order.
export const findTarget = (names = []) => {
    for (const name of names) {
        for (const element of document.querySelectorAll(`[data-tour~="${name}"]`)) {
            const rect = element.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                return element;
            }
        }
    }
    return null;
};
