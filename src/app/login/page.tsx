"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import AuthModal from "@/frontend/components/AuthModal";
import {
  getAuthLinkType,
  getUserProfile,
  isCloudAuthMode,
} from "@/frontend/services/authService";

export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    if (!isCloudAuthMode() || getAuthLinkType()) return;
    let active = true;
    getUserProfile()
      .then((user) => {
        if (active && user) {
          router.replace("/");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <AuthModal
      isOpen={true}
      localModeBanner={!isCloudAuthMode()}
      onReturnToWorkspace={() => router.replace("/")}
      onSuccess={() => router.replace("/")}
    />
  );
}
