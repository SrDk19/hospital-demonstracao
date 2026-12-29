"use client";

import { AdminOverview } from "@/components/admin-overview";
import { DoctorPanel } from "@/components/doctor-panel";
import { NursingPanel } from "@/components/nursing-panel";
import { useUser } from "@/components/panel-shell";
import { PatientPortal } from "@/components/patient-portal";
import { ReceptionPanel } from "@/components/reception-panel";

export default function PanelPage() {
  const user = useUser();
  switch (user.role) {
    case "ADMIN":
      return <AdminOverview />;
    case "RECEPTION":
      return <ReceptionPanel />;
    case "NURSE":
      return <NursingPanel />;
    case "DOCTOR":
      return <DoctorPanel />;
    case "PATIENT":
      return <PatientPortal />;
  }
}
