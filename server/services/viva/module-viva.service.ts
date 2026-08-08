/**
 * moduleViva.ts
 * -------------
 * Helpers for module-level vivas (the cumulative Socratic exam given at the
 * END of a module, e.g. `module_2_viva`), as opposed to per-video concept
 * vivas.
 *
 * Module vivas are NOT tied to a single video, so the 80%-watched video
 * checkpoint gate does not apply to them — they are unlocked by finishing the
 * module's videos, which the manifest tracks separately. We identify them by
 * the `_viva` concept-id suffix so both the API route and the server page can
 * skip the checkpoint redirect consistently.
 */

/** True for cumulative module-level viva concept ids (e.g. "module_2_viva"). */
export function isModuleViva(conceptId: string): boolean {
  return /_viva$/.test(conceptId);
}
