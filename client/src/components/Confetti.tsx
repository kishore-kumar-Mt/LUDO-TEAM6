const CONFETTI_COLORS = ['#f0434e', '#16a34a', '#fbbf24', '#3b82f6', '#a855f7', '#2dd4bf'];

export function Confetti() {
  return (
    <div aria-hidden="true">
      {Array.from({ length: 40 }).map((_, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${(i * 29 + 7) % 100}%`,
            backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            animationDuration: `${2.6 + (i % 6) * 0.45}s`,
            animationDelay: `${(i % 8) * 0.14}s`,
          }}
        />
      ))}
    </div>
  );
}
