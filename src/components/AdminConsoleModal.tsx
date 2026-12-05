"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, KeyRound, Shield, UserPlus, X } from "lucide-react";
import {
  AdminUserItem,
  assignUserParcels,
  AuditLogItem,
  BackupStatusResponse,
  changePassword,
  createUserAdmin,
  fetchAuditLogs,
  fetchBackupsStatus,
  fetchUsers,
  ParcelItem,
  triggerManualBackup,
  updateUserAdmin,
} from "@/lib/api";

interface AdminConsoleModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  initialTab?: "users" | "audit" | "backups" | "password";
  parcels: ParcelItem[];
  onClose: () => void;
}

export default function AdminConsoleModal({
  isOpen,
  isAdmin,
  initialTab = "password",
  parcels,
  onClose,
}: AdminConsoleModalProps) {
  const [tab, setTab] = useState<"users" | "audit" | "backups" | "password">(
    isAdmin ? initialTab : "password"
  );
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [backups, setBackups] = useState<BackupStatusResponse | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Nuevo usuario
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [newRole, setNewRole] = useState("HYDRO_ANALYST");
  const [assignUserId, setAssignUserId] = useState("");
  const [assignParcelId, setAssignParcelId] = useState("");

  // Cambio de contraseña
  const [curPwd, setCurPwd] = useState("");
  const [nextPwd, setNextPwd] = useState("");

  useEffect(() => {
    if (isOpen) {
      setTab(isAdmin ? initialTab : "password");
      setMsg(null);
    }
  }, [isOpen, isAdmin, initialTab]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [uList, lList, bStat] = await Promise.all([
        fetchUsers(),
        fetchAuditLogs(actionFilter || undefined),
        fetchBackupsStatus(),
      ]);
      setUsers(uList);
      setLogs(lList);
      setBackups(bStat);
      if (!assignUserId && uList[0]) setAssignUserId(uList[0].id);
      if (!assignParcelId && parcels[0] && !parcels[0].id.startsWith("demo-")) {
        setAssignParcelId(parcels[0].id);
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error cargando consola ADMIN");
    }
  }, [isAdmin, actionFilter, assignUserId, assignParcelId, parcels]);

  useEffect(() => {
    if (isOpen && isAdmin) {
      loadAdminData();
    }
  }, [isOpen, isAdmin, loadAdminData]);

  if (!isOpen) return null;

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await createUserAdmin({
        email: newEmail.trim(),
        full_name: newName.trim(),
        password: newPwd,
        role: newRole,
      });
      setNewEmail("");
      setNewName("");
      setNewPwd("");
      setMsg("Usuario creado.");
      await loadAdminData();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "No se pudo crear usuario");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(u: AdminUserItem) {
    setBusy(true);
    setMsg(null);
    try {
      await updateUserAdmin(u.id, { is_active: !u.is_active });
      await loadAdminData();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error actualizando usuario");
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignParcel() {
    if (!assignUserId || !assignParcelId) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await assignUserParcels(assignUserId, [assignParcelId]);
      setMsg(`Asignación guardada (nuevas: ${res.newly_assigned}).`);
      await loadAdminData();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error asignando parcela");
    } finally {
      setBusy(false);
    }
  }

  async function handleTriggerBackup() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await triggerManualBackup();
      setMsg(
        `Respaldo guardado: ${res.backup_key} (${res.parcels_count} parcelas, ${res.simulations_count} sims).`
      );
      await loadAdminData();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error ejecutando respaldo");
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await changePassword(curPwd, nextPwd);
      setCurPwd("");
      setNextPwd("");
      setMsg("Contraseña actualizada correctamente.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error cambiando contraseña");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-3xl rounded-xl border border-slate-800 bg-[#111921] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Shield className="w-4 h-4 text-sky-400" />
            <span>{isAdmin ? "Consola de Administración y Seguridad" : "Seguridad de Cuenta"}</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-slate-800 px-4 py-2 text-xs bg-slate-950/60">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setTab("users")}
                className={`px-3 py-1 rounded ${tab === "users" ? "bg-sky-500/20 text-sky-300" : "text-slate-400"}`}
              >
                Usuarios & Parcelas
              </button>
              <button
                type="button"
                onClick={() => setTab("audit")}
                className={`px-3 py-1 rounded ${tab === "audit" ? "bg-sky-500/20 text-sky-300" : "text-slate-400"}`}
              >
                Auditoría ({logs.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("backups")}
                className={`px-3 py-1 rounded ${tab === "backups" ? "bg-sky-500/20 text-sky-300" : "text-slate-400"}`}
              >
                Respaldos
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setTab("password")}
            className={`px-3 py-1 rounded flex items-center gap-1 ${tab === "password" ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400"}`}
          >
            <KeyRound className="w-3 h-3" /> Cambiar Contraseña
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {msg && (
            <div className="rounded border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sky-200">
              {msg}
            </div>
          )}

          {tab === "users" && isAdmin && (
            <div className="space-y-4">
              <form onSubmit={handleCreateUser} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-sky-400" /> Crear Usuario
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  <input
                    type="email"
                    required
                    placeholder="Correo"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Nombre completo"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="Contraseña (mín 8)"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="AGRO_TECH">AGRO_TECH</option>
                    <option value="HYDRO_ANALYST">HYDRO_ANALYST</option>
                    <option value="PRODUCER">PRODUCER</option>
                    <option value="VIEWER">VIEWER</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-sky-500 hover:bg-sky-400 px-3 py-1 font-semibold text-slate-950"
                >
                  Crear Usuario
                </button>
              </form>

              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                <div className="font-semibold text-slate-200">Asignar Parcela a Usuario</div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={assignUserId}
                    onChange={(e) => setAssignUserId(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email} ({u.role})
                      </option>
                    ))}
                  </select>
                  <select
                    value={assignParcelId}
                    onChange={(e) => setAssignParcelId(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                  >
                    {parcels
                      .filter((p) => !p.id.startsWith("demo-"))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !assignUserId || !assignParcelId}
                    onClick={handleAssignParcel}
                    className="rounded bg-emerald-500 hover:bg-emerald-400 px-3 py-1 font-semibold text-slate-950 disabled:opacity-40"
                  >
                    Asignar Acceso
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-slate-100">{u.full_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {u.email} · <span className="text-sky-300">{u.role}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        u.is_active
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {u.is_active ? "Activo" : "Inactivo"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "audit" && isAdmin && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Filtrar acción (ej. LOGIN, TRIGGER_BACKUP)"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="flex-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1"
                />
                <button
                  type="button"
                  onClick={loadAdminData}
                  className="rounded bg-slate-800 px-3 py-1 text-sky-300"
                >
                  Filtrar
                </button>
              </div>
              <div className="space-y-1 max-h-72 overflow-y-auto">
                {logs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-[11px]"
                  >
                    <span>
                      <strong className="text-sky-300">{l.action}</strong> · {l.resource_type}{" "}
                      <span className="text-slate-500">{l.resource_id?.slice(0, 12)}</span>
                    </span>
                    <span className="font-mono text-slate-400">
                      {new Date(l.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "backups" && isAdmin && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div>
                  <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-emerald-400" />
                    Estado MinIO: {backups?.status || "Verificando..."}
                  </div>
                  <div className="text-[11px] text-slate-400">Bucket: {backups?.bucket}</div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleTriggerBackup}
                  className="rounded bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 font-semibold text-slate-950"
                >
                  Ejecutar Respaldo Manual
                </button>
              </div>
              <div className="space-y-1">
                {(backups?.recent_backups || []).map((b) => (
                  <div
                    key={b.key}
                    className="flex justify-between rounded border border-slate-800 bg-slate-950 px-3 py-1.5 text-[11px]"
                  >
                    <span className="font-mono text-sky-300">{b.key}</span>
                    <span className="text-slate-400">{b.size_bytes} bytes</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "password" && (
            <form onSubmit={handlePasswordSubmit} className="space-y-3 max-w-sm">
              <div className="space-y-1">
                <label className="text-slate-300">Contraseña actual</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={curPwd}
                  onChange={(e) => setCurPwd(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300">Nueva contraseña</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={nextPwd}
                  onChange={(e) => setNextPwd(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded bg-emerald-500 hover:bg-emerald-400 px-4 py-1.5 font-semibold text-slate-950"
              >
                Actualizar Contraseña
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
