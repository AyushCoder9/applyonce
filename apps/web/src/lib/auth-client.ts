"use client";
import { createAuthClient } from "better-auth/react";
import { phoneNumberClient, emailOTPClient, inferAdditionalFields } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import type { Auth } from "./auth";

export const authClient = createAuthClient({ plugins: [phoneNumberClient(), emailOTPClient(), passkeyClient(), inferAdditionalFields<Auth>()] });
export const { useSession, signOut } = authClient;
