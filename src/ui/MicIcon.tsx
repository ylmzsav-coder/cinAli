/** Mikrofon simgesi: kullanıcının beğendiği 🎤 emojisi (Aralık 2026; eskiden beyaz SVG çizimdi). */
export function MicIcon({ size = "1em" }: { size?: string; color?: string }) {
  // Kullanıcının beğendiği mikrofon emojisi (Okey masasındaki sesli sohbet düğmesi): bütün sesli sohbet odalarında
  return <span className="mic-icon mic-emoji" aria-hidden style={{ fontSize: size, lineHeight: 1 }}>🎤</span>;
}
