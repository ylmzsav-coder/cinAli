/**
 * Uygunsuz resim denetimi (cihazda): NSFWJS MobileNetV2 modeli (MIT) ve TensorFlow.js (Apache-2.0).
 * Resim hiçbir yere gönderilmez; model uygulamayla gelir ve yalnızca ilk resim seçilince yüklenir
 * (bu modül ayrı parça olarak "photocheck-*.js" adıyla derlenir, önbelleğe önceden alınmaz).
 *
 * Oyuncular arasında çocuklar da olduğu için eşik sıkıdır: müstehcen (Porn) ve çizim müstehcen
 * (Hentai) toplamı %45'i ya da açık-saçık (Sexy) %75'ı geçerse resim reddedilir.
 */
import * as tf from "@tensorflow/tfjs";
import { load, type NSFWJS } from "nsfwjs/core";
import { MobileNetV2Model } from "nsfwjs/models/mobilenet_v2";

import { verdict } from "./photoverdict";

let model: Promise<NSFWJS> | null = null;
function getModel(): Promise<NSFWJS> {
  if (!model) {
    tf.enableProdMode();
    model = load("MobileNetV2", { modelDefinitions: [MobileNetV2Model] }).catch((e) => { model = null; throw e; });
  }
  return model;
}

/** Resim uygunsuz mu (true = reddet). Model yüklenemezse hata fırlatır. */
export async function isInappropriate(img: HTMLCanvasElement | HTMLImageElement): Promise<boolean> {
  const m = await getModel();
  const preds = await m.classify(img, 5);
  const p: Record<string, number> = {};
  for (const x of preds) p[x.className] = x.probability;
  return verdict(p);
}
