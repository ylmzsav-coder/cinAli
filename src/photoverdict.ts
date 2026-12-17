/** Uygunsuz resim kararı: model olasılıklarından (photocheck.ts). Çocuklar da oynadığı için eşik sıkıdır. */
export const NSFW_LIMIT = 0.45;
export const SEXY_LIMIT = 0.6;

/** true = reddet: müstehcen + çizim müstehcen toplamı %45'i ya da açık-saçık %60'ı geçerse. */
export function verdict(p: Record<string, number>): boolean {
  return (p.Porn ?? 0) + (p.Hentai ?? 0) >= NSFW_LIMIT || (p.Sexy ?? 0) >= SEXY_LIMIT;
}
