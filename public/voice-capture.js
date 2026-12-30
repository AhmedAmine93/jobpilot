// Dans le fil audio du navigateur : le micro devient des blocs de 20 ms à 16 kHz. Rien n'est gardé ici.
class JobPilotCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.at = 0;
    this.last = 0;
    this.block = new Int16Array(320);
    this.fill = 0;
    this.energy = 0;
  }
  process([input]) {
    const channel = input[0];
    if (!channel) return true;
    // Moyenne des échantillons couverts : suffit pour la parole et évite le repliement le plus gênant.
    while (this.at < channel.length) {
      const end = Math.min(channel.length, this.at + this.step);
      let sum = 0,
        n = 0;
      for (let i = Math.floor(this.at); i < end; i++) {
        sum += channel[i];
        n++;
      }
      const value = n ? sum / n : this.last;
      this.last = value;
      this.at += this.step;
      this.block[this.fill++] = Math.max(-1, Math.min(1, value)) * 32767;
      this.energy += value * value;
      if (this.fill === this.block.length) {
        this.port.postMessage({ pcm: this.block, level: Math.sqrt(this.energy / this.fill) });
        this.block = new Int16Array(320);
        this.fill = 0;
        this.energy = 0;
      }
    }
    this.at -= channel.length;
    return true;
  }
}
registerProcessor("jobpilot-capture", JobPilotCapture);
