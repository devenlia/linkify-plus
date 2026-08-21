export type Category = {
	id: number;
	name: string;
	icon: string | null;
	sortIndex: number;
};

export type Link = {
	id: number;
	categoryId: number | null;
	name: string;
	url: string;
	description: string | null;
	/** Content hash of the cached favicon; resolves to `/icons/<hash>`. */
	iconHash: string | null;
	/** Emoji or image URL set by hand; wins over the fetched favicon. */
	iconOverride: string | null;
	sortIndex: number;
	clickCount: number;
	lastOpenedAt: number | null;
	tags: string[];
};

export const UNCATEGORIZED = 0;
