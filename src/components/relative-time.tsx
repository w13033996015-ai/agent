"use client";

import { formatDate, formatDateTime } from "@/lib/utils";
import { useEffect, useState } from "react";

export function RelativeTime({
  iso,
  suffix = "",
}: {
  iso: string;
  suffix?: string;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 服务端与首次水合使用绝对时间，挂载后再切换成“几分钟前”，
  // 避免服务端和客户端算出的相对分钟数不同导致 hydration mismatch。
  return (
    <>{mounted ? `${formatDate(iso)}${suffix}` : `${formatDateTime(iso)}${suffix}`}</>
  );
}
