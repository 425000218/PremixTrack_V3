// Lượng kg lưu số nguyên (BR-01a). Làm tròn thường: phần lẻ từ 0,5 trở lên làm tròn ra xa số 0 (Q-023).
export function roundKg(value: number): number {
  const rounded = Math.sign(value) * Math.round(Math.abs(value));
  return rounded === 0 ? 0 : rounded; // tránh -0
}
