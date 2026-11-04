/* global AudioWorkletProcessor, registerProcessor */
/** Sends the input on in batches, only while keeping; "flush" sends the rest and says so. */
class MontageTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.keep = false;
    this.batch = [];
    this.port.onmessage = (event) => {
      if (event.data === 'start') this.keep = true;
      if (event.data === 'flush') {
        this.send();
        this.port.postMessage('done');
        this.keep = false;
      }
    };
  }
  send() {
    if (this.batch.length) this.port.postMessage(this.batch);
    this.batch = [];
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input.length) return true;
    let peak = 0;
    for (const channel of input) for (const v of channel) peak = Math.max(peak, Math.abs(v));
    this.port.postMessage(peak);
    if (this.keep) {
      this.batch.push(input.slice(0, 2).map((channel) => channel.slice()));
      if (this.batch.length >= 32) this.send();
    }
    return true;
  }
}
registerProcessor('montage-tap', MontageTap);
