// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Locals {
			/** True when the request carries a valid session, or auth is disabled. */
			authed: boolean;
			/** UI language of this instance, from `LINKIFY_LANG`. */
			lang: import('#lib/i18n/index.ts').Locale;
		}
	}
}

export {};
