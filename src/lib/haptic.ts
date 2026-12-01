// Kurzes Vibrations-Feedback (z. B. beim Speichern).
//
// Android/Chrome: navigator.vibrate().
// iPhone/Safari kennt navigator.vibrate nicht. Trick (ab iOS 18): Ein Klick
// auf ein <input type="checkbox" switch> erzeugt dort ein kurzes Haptik-Tippen.
// Muss direkt in einem Tipp-Ereignis aufgerufen werden (nicht nach await).

export function haptic() {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(12)
      return
    }
    const label = document.createElement('label')
    label.ariaHidden = 'true'
    label.style.display = 'none'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    label.appendChild(input)
    document.head.appendChild(label)
    label.click()
    label.remove()
  } catch {
    // Haptik ist nur Zierde – Fehler ignorieren
  }
}
