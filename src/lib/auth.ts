import crypto from "crypto"

// Hash SHA-256 secret contoh lama yang pernah terbit di .env.example.
// Nilai aslinya publik, jadi instalasi yang masih memakainya ditolak:
// operator mana pun bisa memalsukan token admin dengan secret itu.
const KNOWN_EXAMPLE_SECRET_SHA256 = "e2b2584498ac47896a9ce8e5fe486293a7e9f36ac7afd2b80699b90b60c29f1a"

export function isUsableAuthSecret(value: string | undefined): boolean {
  if (!value) return false
  const v = value.trim()
  if (v.length < 32) return false
  if (/ganti|placeholder|contoh|example|changeme/i.test(v)) return false
  const digest = crypto.createHash("sha256").update(v).digest("hex")
  return digest !== KNOWN_EXAMPLE_SECRET_SHA256
}

function getAuthSecret(): string {
  const fromEnv = process.env.AUTH_SECRET || process.env.JWT_SECRET
  if (fromEnv) {
    if (!isUsableAuthSecret(fromEnv)) {
      throw new Error(
        "AUTH_SECRET/JWT_SECRET tidak aman: masih memakai secret contoh dari .env.example, placeholder, atau kurang dari 32 karakter. " +
          "Buat secret acak sendiri (mis. openssl rand -base64 32), isi di .env.local, lalu restart aplikasi."
      )
    }
    return fromEnv.trim()
  }
  // Persistent random local secret per installation to prevent shared public secret forgery
  try {
    const fs = require("fs")
    const path = require("path")
    const secretPath = path.join(process.cwd(), "storage", "auth.secret")
    if (fs.existsSync(secretPath)) {
      const stored = fs.readFileSync(secretPath, "utf-8").trim()
      if (stored) return stored
    }
    const generated = crypto.randomBytes(32).toString("hex")
    const dir = path.dirname(secretPath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(secretPath, generated, { encoding: "utf-8", mode: 0o600 })
    return generated
  } catch {
    throw new Error("AUTH_SECRET wajib diisi; secret cadangan tidak disediakan.")
  }
}

const SECRET = getAuthSecret()

export const AUTH_COOKIE_NAME = "bumdes_auth_token"

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex")
  const hash = crypto.scryptSync(password, salt, 64).toString("hex")
  return `${salt}:${hash}`
}

export function comparePassword(password: string, stored: string): boolean {
  try {
    if (!stored) return false
    // Dukungan hash bcrypt (diawali $2a$ atau $2b$) untuk akun hasil seeding
    if (stored.startsWith("$2")) {
      const bcrypt = require("bcryptjs")
      return bcrypt.compareSync(password, stored)
    }
    if (!stored.includes(":")) return false
    const [salt, hash] = stored.split(":")
    const check = crypto.scryptSync(password, salt, 64).toString("hex")
    return crypto.timingSafeEqual(Buffer.from(check, "hex"), Buffer.from(hash, "hex"))
  } catch {
    return false
  }
}

export function createToken(payload: { id: string; username: string; name: string; role: string; passwordHash?: string }): string {
  const pwdSig = payload.passwordHash ? payload.passwordHash.slice(0, 16) : undefined
  const data = JSON.stringify({
    ...payload,
    passwordHash: undefined,
    ...(pwdSig ? { pwdSig } : {}),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  })
  const b64 = Buffer.from(data).toString("base64url")
  const sig = crypto.createHmac("sha256", SECRET).update(b64).digest("base64url")
  return `${b64}.${sig}`
}

export function verifyToken(token: string): { id: string; username: string; name: string; role: string; pwdSig?: string } | null {
  try {
    if (!token || !token.includes(".")) return null
    const [b64, sig] = token.split(".")
    const expectedSig = crypto.createHmac("sha256", SECRET).update(b64).digest("base64url")
    const sigBuf = Buffer.from(sig)
    const expBuf = Buffer.from(expectedSig)
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null

    const data = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"))
    if (data.exp && Date.now() > data.exp) return null

    return {
      id: data.id,
      username: data.username,
      name: data.name,
      role: data.role,
      pwdSig: data.pwdSig
    }
  } catch {
    return null
  }
}

export async function getUserSession() {
  try {
    const { cookies } = await import("next/headers")
    const cookieStore = await cookies()
    const token = cookieStore.get(AUTH_COOKIE_NAME)
    if (!token) return null
    const payload = verifyToken(token.value)
    if (!payload?.id) return null

    const { db } = await import("./db")
    const user = await db.user.findUnique({
      where: { id: payload.id },
      select: { id: true, username: true, name: true, role: true, passwordHash: true }
    })
    if (!user) return null
    // pwdSig wajib: token tanpa pwdSig tidak pernah diterbitkan login
    // resmi, jadi token palsu hasil secret bocor tidak bisa lolos.
    if (!payload.pwdSig || user.passwordHash.slice(0, 16) !== payload.pwdSig) {
      return null // Token revoked because user changed their password
    }
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role
    }
  } catch {
    return null
  }
}
