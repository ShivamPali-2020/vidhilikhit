"use client";

import dynamic from "next/dynamic";

/** The booking steps in their own chunk (with the birth form and Razorpay's loader), downloaded only on booking pages. */
export const BookingFlowLazy = dynamic(() => import("./BookingFlow").then((m) => m.BookingFlow));
