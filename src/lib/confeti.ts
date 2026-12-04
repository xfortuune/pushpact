import confetti from 'canvas-confetti'

/** Celebración al completar el día */
export function lanzarConfeti() {
  const colores = ['#c6ff3d', '#ff7a2f', '#ffffff', '#38bdf8']
  const fin = Date.now() + 1500
  ;(function frame() {
    confetti({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, colors: colores })
    confetti({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, colors: colores })
    if (Date.now() < fin) requestAnimationFrame(frame)
  })()
  confetti({ particleCount: 140, spread: 100, origin: { y: 0.6 }, colors: colores })
  navigator.vibrate?.([60, 40, 120])
}
