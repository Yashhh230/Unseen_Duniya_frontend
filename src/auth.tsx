import { createContext, useContext, useState, type ReactNode } from 'react'
import { api, getStoredUser, storeSession, type User } from './api'

interface Ctx {
  user: User | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}
const AuthCtx = createContext<Ctx>(null as unknown as Ctx)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(getStoredUser())
  const login = async (email: string, password: string) => {
    const r = await api<{ access_token: string; user: User }>('/auth/login', { body: { email, password } })
    storeSession(r.access_token, r.user)
    setUser(r.user)
  }
  const logout = () => {
    storeSession(null, null)
    setUser(null)
  }
  return <AuthCtx.Provider value={{ user, login, logout }}>{children}</AuthCtx.Provider>
}
