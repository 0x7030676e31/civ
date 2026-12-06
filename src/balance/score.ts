/*
 * What a run is worth: the thresholds of the best ending and what each thing scores.
 */

/** What The Edge asks: how many of those mustered must live, and how much of life must have been flow. */
export const EDGE = { kept: 0.75, flow: 0.4 };

/** Points for each day lived in flow. */
export const FLOW_WORTH = 25;

/** Points for each point of the clock still empty when the end was called down. */
export const CALL_WORTH = 8;

/** What a survivor is worth, by age. */
export const ERA_WORTH = [1, 1.5, 2];
