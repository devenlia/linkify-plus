/**
 * Short confirmations and errors that outlive the dialog that caused them.
 * Rendered once by `Toaster.svelte` in the root layout.
 */
export type Toast = { id: number; message: string; kind: 'success' | 'error' };

const SUCCESS_MS = 3000;
/** Errors stay longer: they usually mean something has to be done again. */
const ERROR_MS = 8000;

class Toasts {
	list = $state<Toast[]>([]);
	#next = 1;

	show(message: string, kind: Toast['kind'] = 'success'): void {
		const id = this.#next++;
		// One message of a kind at a time: a burst of saves is one confirmation.
		this.list = [...this.list.filter((toast) => toast.kind !== kind), { id, message, kind }];
		setTimeout(() => this.dismiss(id), kind === 'error' ? ERROR_MS : SUCCESS_MS);
	}

	dismiss(id: number): void {
		this.list = this.list.filter((toast) => toast.id !== id);
	}
}

export const toasts = new Toasts();
