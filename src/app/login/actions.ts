"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, makeSessionValue, verifyLogin } from "@/lib/auth";

export async function login(_prev: string | undefined, formData: FormData) {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const remember = formData.get("remember") === "1";

  const session = await verifyLogin(username, password);
  if (!session) return "Username atau password salah.";

  (await cookies()).set(COOKIE, makeSessionValue(session), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}), // 30 hari bila "Ingat saya"
  });
  redirect("/");
}
