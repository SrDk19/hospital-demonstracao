"use client";

import { useRouter } from "next/navigation";
import { PatientForm } from "@/components/patient-form";
import { RoleGate } from "@/components/role-gate";
import { createPatient } from "@/lib/api";

export default function NewPatientPage() {
  const router = useRouter();
  return (
    <RoleGate role="RECEPTION">
      <div className="narrow">
        <h1>Novo paciente</h1>
        <PatientForm submit="Cadastrar e continuar" onSave={async (input) => {
          const patient = await createPatient(input);
          router.push(`/painel/pacientes/${patient.id}`);
        }} />
      </div>
    </RoleGate>
  );
}
