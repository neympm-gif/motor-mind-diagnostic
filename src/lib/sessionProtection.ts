// Temporary convenience PIN, not authentication or protection from Android force-stop.
export function validSessionPin(pin: string): boolean {
  return pin === "1234";
}