/** Tab ids for the statistics page. Shared by the server page and the client dashboard. */
export const TAB_IDS = ["overview", "map", "problems", "categories", "about"] as const;
export type TabId = (typeof TAB_IDS)[number];
export const isTabId = (v: string | undefined): v is TabId => !!v && (TAB_IDS as readonly string[]).includes(v);
