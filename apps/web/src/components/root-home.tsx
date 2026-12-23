"use client";

import dynamic from "next/dynamic";
import { useMiniApp } from "./mini-app";

const Dashboard = dynamic(() => import("./dashboard"));

/** Mini App da "/" — ilova bosh sahifasi; boshqalarga server chizgan ochiq landing. */
export function RootHome({ landing }: { landing: React.ReactNode }) {
  const { active } = useMiniApp();
  return active ? <Dashboard /> : landing;
}
