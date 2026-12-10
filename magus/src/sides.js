export function sideOrder(fighters) {
  const sides = [];
  for (const fighter of fighters) {
    if (!sides.includes(fighter.side)) {
      sides.push(fighter.side);
    }
  }
  return sides;
}
