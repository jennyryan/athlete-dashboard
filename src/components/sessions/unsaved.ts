"use client";

/**
 * Unsaved edits in the session table, shared with the session picker so that
 * switching sessions can warn before throwing them away.
 */
let unsaved = 0;
export const setUnsaved = (n: number) => {
  unsaved = n;
};
export const confirmDiscard = () => unsaved === 0 || confirm("Discard unsaved changes?");
