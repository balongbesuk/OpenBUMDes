// Unggah foto bukti (data URL hasil scan/kamera) agar tersimpan sebagai lampiran transaksi.
export async function uploadBuktiDataUrl(dataUrl: string | null | undefined): Promise<string | null> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null
  const blob = await (await fetch(dataUrl)).blob()
  const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg"
  const form = new FormData()
  form.append("standalone", "1")
  form.append("file", new File([blob], `scan-nota.${ext}`, { type: blob.type || "image/jpeg" }))
  const res = await fetch("/api/cash-book/upload", { method: "POST", body: form })
  const json = await res.json()
  if (!json.success) throw new Error(json.error || "Gagal mengunggah foto bukti")
  return json.attachmentUrl as string
}
export async function uploadBuktiFile(file: File, coretanId?: string): Promise<string> {
  const form = new FormData()
  if (coretanId) form.append("coretanId", coretanId)
  else form.append("standalone", "1")
  form.append("file", file)
  const res = await fetch("/api/cash-book/upload", { method: "POST", body: form })
  const json = await res.json()
  if (!json.success) throw new Error(json.error || "Gagal mengunggah foto bukti")
  return json.attachmentUrl as string
}
