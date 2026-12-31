/** Un micrófono que anda en una prueba: un tono parejo. Al del equipo no se le pide nada. */
export function microfonoDePrueba() {
  const dispositivos = navigator.mediaDevices;
  const original = dispositivos.getUserMedia.bind(dispositivos);
  const pistas: MediaStreamTrack[] = [];
  const contexto = new AudioContext();
  dispositivos.getUserMedia = async () => {
    const salida = contexto.createMediaStreamDestination();
    const tono = contexto.createOscillator();
    const volumen = contexto.createGain();
    volumen.gain.value = 0.4;
    tono.connect(volumen).connect(salida);
    tono.start();
    pistas.push(...salida.stream.getTracks());
    return salida.stream;
  };
  return {
    pistas,
    devolver: () => {
      dispositivos.getUserMedia = original;
      void contexto.close();
    },
  };
}
