// Implements: REQ-ADECCA-20, REQ-ADECCA-30
export function adeccaEnabled() {
  return process.env.NEXT_PUBLIC_CEOUBB_ADECCA === "enabled";
}
