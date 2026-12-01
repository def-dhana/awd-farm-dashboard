import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import type { RiwayatTimbang, StatusTernak, Ternak } from "./types/ternak";

type ActiveSlide = "dashboard" | "input" | "data";

const AUTH_DOMAIN = "awdfarm.com";
const TARGET_BOBOT_PANEN = 450;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Palet senada Lambang No. 3 (charcoal-hijau gelap, emas, krem gading, dan sage lembut)
const THEME = {
  sidebarBg: "linear-gradient(180deg, #13221d 0%, #0c1512 100%)",
  sidebarBorder: "rgba(212, 175, 55, 0.28)",
  mainBg: "linear-gradient(145deg, #efe7d6 0%, #e7ece7 52%, #f3ecdc 100%)",
  panelCream: "linear-gradient(135deg, #fcf8ee 0%, #f3e8ce 100%)",
  panelSage: "linear-gradient(135deg, #f3f8f4 0%, #e1ece4 100%)",
  panelGoldTint: "linear-gradient(135deg, #fffdf7 0%, #f7efd9 100%)",
  panelCharcoalTint: "linear-gradient(135deg, #f8faf9 0%, #e8edea 100%)",
  gold: "#d4af37",
  goldDark: "#8f6a10",
  goldSoft: "#e8ca6b",
  forest: "#1b4332",
  forestDark: "#10281e",
  ink: "#0f172a",
  muted: "#475569",
  cardBorder: "#d6cebe",
};

const FONT_BANNER = 'Georgia, "Times New Roman", serif';
const FONT_METRICS = "Inter, system-ui, -apple-system, sans-serif";
const FONT_CHART =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const FONT_COMPOSITION = '"Trebuchet MS", "Segoe UI", sans-serif';
const FONT_INPUT_LEFT = 'Georgia, "Times New Roman", serif';
const FONT_INPUT_RIGHT =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function getLocalTodayDate(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().split("T")[0];
}

function hitungSelisihHari(prevDateStr: string, nextDateStr: string): number {
  const prevMs = new Date(`${prevDateStr}T00:00:00`).getTime();
  const nextMs = new Date(`${nextDateStr}T00:00:00`).getTime();
  if (Number.isNaN(prevMs) || Number.isNaN(nextMs)) return 1;
  return Math.round((nextMs - prevMs) / MS_PER_DAY);
}

function hitungAdg(
  bobotSebelumnya: number,
  bobotSekarang: number,
  selisihHari: number,
): number {
  const pembagiHari = Math.max(1, selisihHari);
  return Number(((bobotSekarang - bobotSebelumnya) / pembagiHari).toFixed(3));
}

function formatSupabaseError(message?: string): string {
  if (!message) return "Terjadi kesalahan saat berkomunikasi dengan database.";
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Username atau password salah. Pastikan akun sudah terdaftar.";
  }
  if (lower.includes("duplicate key") || lower.includes("unique")) {
    return "Nomor tag tersebut sudah terdaftar. Gunakan nomor tag yang berbeda.";
  }
  return message;
}

function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];

  const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function LambangAwd({ size = 84 }: { size?: number }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "14px",
          background: "#111615",
          border: `1.5px solid ${THEME.gold}`,
          color: THEME.goldSoft,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: FONT_BANNER,
          fontWeight: 700,
          letterSpacing: "0.06em",
          fontSize: `${Math.max(12, Math.round(size * 0.22))}px`,
          flexShrink: 0,
        }}
      >
        <span>AWD</span>
        <span
          style={{
            fontFamily: FONT_METRICS,
            fontSize: "9px",
            letterSpacing: "0.14em",
            marginTop: "2px",
          }}
        >
          FARM
        </span>
      </div>
    );
  }

  return (
    <img
      src="/logo-awd-3.png"
      alt="Lambang Kandang AWD Farm"
      onError={() => setImgFailed(true)}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        objectFit: "contain",
        borderRadius: "12px",
        background: "#111615",
        border: `1px solid ${THEME.sidebarBorder}`,
        flexShrink: 0,
      }}
    />
  );
}

function GrafikBobotTernak({ items }: { items: Ternak[] }) {
  const chartItems = items.slice(0, 6);
  if (chartItems.length === 0) {
    return (
      <div
        style={{
          padding: "2rem 1rem",
          textAlign: "center",
          color: THEME.muted,
          fontSize: "0.9rem",
          background: "#f8fafc",
          borderRadius: "10px",
          border: "1px dashed #cbd5e1",
        }}
      >
        Belum ada data bobot ternak untuk ditampilkan pada grafik.
      </div>
    );
  }

  const maxBobot = Math.max(
    TARGET_BOBOT_PANEN,
    ...chartItems.map((t) => Number(t.bobot_terkini ?? t.bobot_awal)),
  );

  return (
    <div
      style={{
        background: "rgba(255, 255, 255, 0.75)",
        borderRadius: "10px",
        padding: "1rem",
        border: `1px solid ${THEME.cardBorder}`,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "0.8rem",
          flexWrap: "wrap",
          gap: "0.5rem",
        }}
      >
        <span
          style={{
            fontSize: "0.84rem",
            fontWeight: 700,
            color: THEME.ink,
          }}
        >
          GRAFIK BOBOT TERKINI
        </span>
        <span
          style={{
            fontSize: "0.75rem",
            color: THEME.goldDark,
            background: "#fef7e0",
            border: "1px solid #e7ca77",
            padding: "0.15rem 0.5rem",
            borderRadius: "999px",
            fontWeight: 700,
          }}
        >
          TARGET: {TARGET_BOBOT_PANEN} KG
        </span>
      </div>

      <div style={{ display: "grid", gap: "0.7rem" }}>
        {chartItems.map((t) => {
          const terkini = Number(t.bobot_terkini ?? t.bobot_awal);
          const pct = Math.min(100, Math.max(6, (terkini / maxBobot) * 100));
          const isReady =
            terkini >= TARGET_BOBOT_PANEN || t.status === "Siap Panen";

          return (
            <div key={t.id} style={{ display: "grid", gap: "0.25rem" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "0.8rem",
                  color: "#1e293b",
                  fontWeight: 600,
                }}
              >
                <span>
                  {t.nomor_tag}{" "}
                  <span style={{ color: THEME.muted, fontWeight: 500 }}>
                    [{t.ras_sapi}]
                  </span>
                </span>
                <span>{terkini} kg</span>
              </div>
              <div
                style={{
                  width: "100%",
                  height: "10px",
                  borderRadius: "999px",
                  background: "#e2e0d8",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: "100%",
                    borderRadius: "999px",
                    background: isReady
                      ? `linear-gradient(90deg, ${THEME.forest} 0%, ${THEME.gold} 100%)`
                      : "linear-gradient(90deg, #334155 0%, #64748b 100%)",
                    transition: "width 0.3s ease",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [loginUsername, setLoginUsername] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeSlide, setActiveSlide] = useState<ActiveSlide>("dashboard");

  const [dataTernak, setDataTernak] = useState<Ternak[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [searchTag, setSearchTag] = useState<string>("");
  const [selectedTernakId, setSelectedTernakId] = useState<string | null>(null);

  const [nomorTag, setNomorTag] = useState<string>("");
  const [rasSapi, setRasSapi] = useState<string>("Limousin");
  const [bobotAwal, setBobotAwal] = useState<string>("");
  const [tanggalMasuk, setTanggalMasuk] = useState<string>(getLocalTodayDate);

  const [timbangTernakId, setTimbangTernakId] = useState<string>("");
  const [bobotTerkini, setBobotTerkini] = useState<string>("");
  const [tanggalTimbang, setTanggalTimbang] =
    useState<string>(getLocalTodayDate);

  useEffect(() => {
    let isMounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      setSession(data.session);
      setAuthChecking(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthChecking(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);

    const rawUser = loginUsername.trim().toLowerCase();
    if (!rawUser || !loginPassword) {
      setAuthError("Masukkan username dan password.");
      return;
    }

    const emailToUse = rawUser.includes("@")
      ? rawUser
      : `${rawUser}@${AUTH_DOMAIN}`;

    setAuthLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: emailToUse,
      password: loginPassword,
    });
    setAuthLoading(false);

    if (error) {
      setAuthError(formatSupabaseError(error.message));
      return;
    }

    setLoginPassword("");
    setActiveSlide("dashboard");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setDataTernak([]);
    setSelectedTernakId(null);
    setErrorMsg(null);
    setInfoMsg(null);
  }

  async function fetchTernak() {
    setLoading(true);
    setErrorMsg(null);

    const { data, error } = await supabase
      .from("ternak")
      .select(
        `
        *,
        riwayat_timbang (
          id,
          ternak_id,
          tanggal_timbang,
          bobot_terkini,
          adg,
          created_at
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMsg(formatSupabaseError(error.message));
      setLoading(false);
      return;
    }

    const formatted: Ternak[] = (data ?? []).map((item) => {
      const sortedLogs: RiwayatTimbang[] = [
        ...(item.riwayat_timbang ?? []),
      ].sort(
        (a, b) =>
          new Date(b.tanggal_timbang).getTime() -
          new Date(a.tanggal_timbang).getTime(),
      );
      const latestLog = sortedLogs[0];

      return {
        ...item,
        bobot_awal: Number(item.bobot_awal),
        bobot_terkini: latestLog
          ? Number(latestLog.bobot_terkini)
          : Number(item.bobot_awal),
        adg_terakhir:
          latestLog?.adg !== null && latestLog?.adg !== undefined
            ? Number(latestLog.adg)
            : null,
        riwayat_timbang: sortedLogs,
      };
    });

    setDataTernak(formatted);

    setTimbangTernakId((prevId) => {
      const stillExists = formatted.some((t) => t.id === prevId);
      if (stillExists) return prevId;
      return formatted.length > 0 ? formatted[0].id : "";
    });

    setLoading(false);
  }

  useEffect(() => {
    if (session) {
      fetchTernak();
    }
  }, [session]);

  async function handleTambahTernak(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const bobotNum = Number(bobotAwal);
    if (
      !nomorTag.trim() ||
      !rasSapi.trim() ||
      !Number.isFinite(bobotNum) ||
      bobotNum <= 0
    ) {
      setErrorMsg("Lengkapi nomor tag, ras sapi, dan bobot awal (> 0 kg).");
      return;
    }
    if (!tanggalMasuk) {
      setErrorMsg("Tanggal masuk wajib diisi.");
      return;
    }

    setSubmitting(true);
    const statusAwal: StatusTernak =
      bobotNum >= TARGET_BOBOT_PANEN ? "Siap Panen" : "Penggemukan";

    const { data: created, error } = await supabase
      .from("ternak")
      .insert({
        nomor_tag: nomorTag.trim().toUpperCase(),
        ras_sapi: rasSapi.trim(),
        bobot_awal: bobotNum,
        tanggal_masuk: tanggalMasuk,
        status: statusAwal,
      })
      .select()
      .single();

    if (error || !created) {
      setErrorMsg(formatSupabaseError(error?.message));
      setSubmitting(false);
      return;
    }

    const { error: initLogError } = await supabase
      .from("riwayat_timbang")
      .insert({
        ternak_id: created.id,
        tanggal_timbang: tanggalMasuk,
        bobot_terkini: bobotNum,
        adg: null,
      });

    if (initLogError) {
      setErrorMsg(
        `Ternak tersimpan, tetapi riwayat timbang awal gagal dibuat: ${formatSupabaseError(initLogError.message)}`,
      );
      setSubmitting(false);
      await fetchTernak();
      return;
    }

    setNomorTag("");
    setBobotAwal("");
    setTimbangTernakId(created.id);
    setInfoMsg(`Data ternak ${created.nomor_tag} berhasil ditambahkan.`);
    setSubmitting(false);
    await fetchTernak();
  }

  async function handleTambahTimbang(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const bobotBaru = Number(bobotTerkini);
    if (!timbangTernakId || !Number.isFinite(bobotBaru) || bobotBaru <= 0) {
      setErrorMsg("Pilih ternak dan masukkan bobot terkini (> 0 kg).");
      return;
    }
    if (!tanggalTimbang) {
      setErrorMsg("Tanggal timbang wajib diisi.");
      return;
    }

    const targetTernak = dataTernak.find((t) => t.id === timbangTernakId);
    if (!targetTernak) {
      setErrorMsg("Data ternak tidak ditemukan.");
      return;
    }

    const logsAsc = [...(targetTernak.riwayat_timbang ?? [])].sort(
      (a, b) =>
        new Date(a.tanggal_timbang).getTime() -
        new Date(b.tanggal_timbang).getTime(),
    );
    const lastEntry = logsAsc[logsAsc.length - 1];

    const prevWeight = lastEntry
      ? Number(lastEntry.bobot_terkini)
      : Number(targetTernak.bobot_awal);
    const prevDateStr = lastEntry
      ? lastEntry.tanggal_timbang
      : targetTernak.tanggal_masuk;

    const selisihHari = hitungSelisihHari(prevDateStr, tanggalTimbang);
    if (selisihHari < 0) {
      setErrorMsg(
        `Tanggal timbang (${tanggalTimbang}) tidak boleh lebih awal dari pencatatan sebelumnya (${prevDateStr}).`,
      );
      return;
    }

    setSubmitting(true);
    const calculatedAdg = hitungAdg(prevWeight, bobotBaru, selisihHari);

    const { error: timbangError } = await supabase
      .from("riwayat_timbang")
      .insert({
        ternak_id: targetTernak.id,
        tanggal_timbang: tanggalTimbang,
        bobot_terkini: bobotBaru,
        adg: calculatedAdg,
      });

    if (timbangError) {
      setErrorMsg(formatSupabaseError(timbangError.message));
      setSubmitting(false);
      return;
    }

    const nextStatus: StatusTernak =
      targetTernak.status === "Terjual"
        ? "Terjual"
        : bobotBaru >= TARGET_BOBOT_PANEN
          ? "Siap Panen"
          : targetTernak.status;

    const { error: statusError } = await supabase
      .from("ternak")
      .update({ status: nextStatus })
      .eq("id", targetTernak.id);

    if (statusError) {
      setErrorMsg(
        `Timbang tersimpan, tetapi status ternak gagal diperbarui: ${formatSupabaseError(statusError.message)}`,
      );
    } else {
      setInfoMsg(
        `Penimbangan ${targetTernak.nomor_tag} tersimpan (${bobotBaru} kg | ADG: ${calculatedAdg} kg/hari).`,
      );
    }

    setBobotTerkini("");
    setSubmitting(false);
    await fetchTernak();
  }

  async function handleHapusLogTimbang(
    ternakItem: Ternak,
    logItem: RiwayatTimbang,
  ) {
    const yakin = window.confirm(
      `Hapus catatan timbang tanggal ${logItem.tanggal_timbang} (${logItem.bobot_terkini} kg) untuk ${ternakItem.nomor_tag}?`,
    );
    if (!yakin) return;

    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    const { error: delError } = await supabase
      .from("riwayat_timbang")
      .delete()
      .eq("id", logItem.id);

    if (delError) {
      setErrorMsg(formatSupabaseError(delError.message));
      setSubmitting(false);
      return;
    }

    const remainingAsc = [...(ternakItem.riwayat_timbang ?? [])]
      .filter((r) => r.id !== logItem.id)
      .sort(
        (a, b) =>
          new Date(a.tanggal_timbang).getTime() -
          new Date(b.tanggal_timbang).getTime(),
      );

    let prevWeight = Number(ternakItem.bobot_awal);
    let prevDateStr = ternakItem.tanggal_masuk;
    let hasRecalcError = false;

    for (let i = 0; i < remainingAsc.length; i++) {
      const currentLog = remainingAsc[i];
      const currentWeight = Number(currentLog.bobot_terkini);
      const isInitialBaseline =
        i === 0 &&
        currentLog.adg === null &&
        currentLog.tanggal_timbang === ternakItem.tanggal_masuk;

      const selisihHari = hitungSelisihHari(
        prevDateStr,
        currentLog.tanggal_timbang,
      );
      const newAdg = isInitialBaseline
        ? null
        : hitungAdg(prevWeight, currentWeight, selisihHari);

      const { error: updError } = await supabase
        .from("riwayat_timbang")
        .update({ adg: newAdg })
        .eq("id", currentLog.id);

      if (updError) {
        hasRecalcError = true;
      }

      prevWeight = currentWeight;
      prevDateStr = currentLog.tanggal_timbang;
    }

    if (hasRecalcError) {
      setErrorMsg(
        "Log dihapus, tetapi ada kendala saat menghitung ulang sebagian ADG.",
      );
    } else {
      setInfoMsg(
        `Log timbang ${logItem.tanggal_timbang} dihapus & ADG ${ternakItem.nomor_tag} diperbarui.`,
      );
    }

    setSubmitting(false);
    await fetchTernak();
  }

  async function handleUbahStatus(item: Ternak, nextStatus: StatusTernak) {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    const { error } = await supabase
      .from("ternak")
      .update({ status: nextStatus })
      .eq("id", item.id);

    setSubmitting(false);

    if (error) {
      setErrorMsg(formatSupabaseError(error.message));
      return;
    }

    setInfoMsg(
      `Status ternak ${item.nomor_tag} diubah menjadi "${nextStatus}".`,
    );
    await fetchTernak();
  }

  async function handleHapusTernak(item: Ternak) {
    const yakin = window.confirm(
      `Hapus data ternak ${item.nomor_tag} beserta seluruh riwayat timbangnya?`,
    );
    if (!yakin) return;

    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    const { error } = await supabase.from("ternak").delete().eq("id", item.id);
    setSubmitting(false);

    if (error) {
      setErrorMsg(formatSupabaseError(error.message));
      return;
    }

    if (selectedTernakId === item.id) {
      setSelectedTernakId(null);
    }
    setInfoMsg(`Data ternak ${item.nomor_tag} telah dihapus.`);
    await fetchTernak();
  }

  function handleEksporRekapCsv() {
    setErrorMsg(null);
    if (dataTernak.length === 0) {
      setErrorMsg("Belum ada data ternak untuk diekspor.");
      return;
    }

    const today = getLocalTodayDate();
    const headers = [
      "Nomor Tag",
      "Ras Sapi",
      "Tanggal Masuk",
      "Bobot Awal (kg)",
      "Bobot Terkini (kg)",
      "Total Kenaikan (kg)",
      "ADG Terakhir (kg/hari)",
      "Status",
    ];

    const rows = dataTernak.map((t) => {
      const terkini = Number(t.bobot_terkini ?? t.bobot_awal);
      const kenaikan = Number((terkini - Number(t.bobot_awal)).toFixed(2));
      return [
        t.nomor_tag,
        t.ras_sapi,
        t.tanggal_masuk,
        t.bobot_awal,
        terkini,
        kenaikan,
        t.adg_terakhir ?? "",
        t.status,
      ];
    });

    downloadCsvFile(`rekap-ternak-awd-farm-${today}.csv`, headers, rows);
    setInfoMsg("File CSV rekap populasi ternak berhasil diunduh.");
  }

  function handleEksporRiwayatCsv() {
    setErrorMsg(null);
    const allLogs = dataTernak.flatMap((t) =>
      [...(t.riwayat_timbang ?? [])]
        .sort(
          (a, b) =>
            new Date(a.tanggal_timbang).getTime() -
            new Date(b.tanggal_timbang).getTime(),
        )
        .map((log) => ({
          nomor_tag: t.nomor_tag,
          ras_sapi: t.ras_sapi,
          tanggal_timbang: log.tanggal_timbang,
          bobot_terkini: log.bobot_terkini,
          adg: log.adg,
          status: t.status,
        })),
    );

    if (allLogs.length === 0) {
      setErrorMsg("Belum ada riwayat penimbangan untuk diekspor.");
      return;
    }

    const today = getLocalTodayDate();
    const headers = [
      "Nomor Tag",
      "Ras Sapi",
      "Tanggal Timbang",
      "Bobot Tercatat (kg)",
      "ADG (kg/hari)",
      "Status Saat Ini",
    ];

    const rows = allLogs.map((l) => [
      l.nomor_tag,
      l.ras_sapi,
      l.tanggal_timbang,
      l.bobot_terkini,
      l.adg ?? "Bobot Awal",
      l.status,
    ]);

    downloadCsvFile(`riwayat-timbang-awd-farm-${today}.csv`, headers, rows);
    setInfoMsg("File CSV riwayat penimbangan berhasil diunduh.");
  }

  const selectedTernak = useMemo(
    () => dataTernak.find((t) => t.id === selectedTernakId) ?? null,
    [dataTernak, selectedTernakId],
  );

  const statistik = useMemo(() => {
    const aktif = dataTernak.filter((t) => t.status !== "Terjual");
    const totalPopulasi = aktif.length;
    const avgBobot =
      totalPopulasi > 0
        ? (
            aktif.reduce(
              (acc, t) => acc + Number(t.bobot_terkini ?? t.bobot_awal),
              0,
            ) / totalPopulasi
          ).toFixed(1)
        : "0.0";

    const adgList = aktif
      .map((t) => t.adg_terakhir)
      .filter(
        (v): v is number => v !== null && v !== undefined && Number.isFinite(v),
      );
    const avgAdg =
      adgList.length > 0
        ? (adgList.reduce((a, b) => a + b, 0) / adgList.length).toFixed(3)
        : "0.000";

    const siapPanenCount = aktif.filter(
      (t) => t.status === "Siap Panen",
    ).length;
    const penggemukanCount = aktif.filter(
      (t) => t.status === "Penggemukan",
    ).length;
    const terjualCount = dataTernak.filter(
      (t) => t.status === "Terjual",
    ).length;

    const rasCount: Record<string, number> = {};
    for (const t of dataTernak) {
      const key = t.ras_sapi.trim() || "Lainnya";
      rasCount[key] = (rasCount[key] ?? 0) + 1;
    }

    return {
      totalPopulasi,
      avgBobot,
      avgAdg,
      siapPanenCount,
      penggemukanCount,
      terjualCount,
      rasList: Object.entries(rasCount),
    };
  }, [dataTernak]);

  const filteredTernak = useMemo(() => {
    const q = searchTag.trim().toLowerCase();
    if (!q) return dataTernak;
    return dataTernak.filter(
      (t) =>
        t.nomor_tag.toLowerCase().includes(q) ||
        t.ras_sapi.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q),
    );
  }, [dataTernak, searchTag]);

  const cardStyle = {
    boxSizing: "border-box" as const,
    border: `1px solid ${THEME.cardBorder}`,
    borderRadius: "14px",
    padding: "1.25rem",
    background: THEME.panelGoldTint,
    color: THEME.ink,
    boxShadow: "0 8px 22px -6px rgba(15, 23, 42, 0.09)",
  };

  const inputStyle = {
    boxSizing: "border-box" as const,
    width: "100%",
    minWidth: 0,
    padding: "0.65rem 0.75rem",
    borderRadius: "8px",
    border: "1px solid #c9c2b2",
    background: "#ffffff",
    color: THEME.ink,
    fontSize: "0.95rem",
  };

  if (authChecking) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: THEME.mainBg,
          color: THEME.ink,
          fontFamily: FONT_METRICS,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        Memuat...
      </div>
    );
  }

  if (!session) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: THEME.mainBg,
          color: THEME.ink,
          fontFamily: FONT_METRICS,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1.25rem",
        }}
      >
        <div style={{ ...cardStyle, width: "100%", maxWidth: "420px" }}>
          <div
            style={{
              marginBottom: "1.25rem",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              gap: "0.6rem",
            }}
          >
            <LambangAwd size={88} />
            <h1
              style={{
                margin: 0,
                fontSize: "1.5rem",
                color: THEME.ink,
                fontFamily: FONT_BANNER,
              }}
            >
              Kandang AWD Farm
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: "0.9rem",
                color: THEME.muted,
              }}
            >
              Masuk ke akun pengelola kandang
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              style={{
                background: "#fee2e2",
                color: "#991b1b",
                padding: "0.7rem 0.9rem",
                borderRadius: "8px",
                fontSize: "0.88rem",
                marginBottom: "1rem",
              }}
            >
              {authError}
            </div>
          )}

          <form
            onSubmit={handleLogin}
            style={{ display: "grid", gap: "0.9rem" }}
          >
            <label
              style={{
                display: "grid",
                gap: "0.3rem",
                fontSize: "0.9rem",
                fontWeight: 600,
                color: "#1e293b",
              }}
            >
              Username
              <input
                type="text"
                autoComplete="username"
                placeholder="Masukkan username"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                style={inputStyle}
              />
            </label>

            <label
              style={{
                display: "grid",
                gap: "0.3rem",
                fontSize: "0.9rem",
                fontWeight: 600,
                color: "#1e293b",
              }}
            >
              Password
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                style={inputStyle}
              />
            </label>

            <button
              type="submit"
              disabled={authLoading}
              style={{
                marginTop: "0.25rem",
                padding: "0.72rem 1rem",
                borderRadius: "8px",
                border: "none",
                background: `linear-gradient(135deg, ${THEME.forest} 0%, ${THEME.forestDark} 100%)`,
                color: THEME.goldSoft,
                fontWeight: 700,
                fontSize: "0.95rem",
                cursor: authLoading ? "not-allowed" : "pointer",
              }}
            >
              {authLoading ? "Memproses..." : "Masuk"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const sidebarBtnStyle = (slide: ActiveSlide) => ({
    width: "100%",
    textAlign: "left" as const,
    padding: "0.75rem 0.95rem",
    borderRadius: "9px",
    border:
      activeSlide === slide
        ? `1px solid ${THEME.gold}`
        : "1px solid transparent",
    background:
      activeSlide === slide ? "rgba(212, 175, 55, 0.16)" : "transparent",
    color: activeSlide === slide ? THEME.goldSoft : "#e2e8f0",
    fontWeight: 600,
    fontSize: "0.9rem",
    fontFamily: FONT_METRICS,
    cursor: "pointer",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  });

  return (
    <div
      style={{
        minHeight: "100vh",
        background: THEME.mainBg,
        color: THEME.ink,
        fontFamily: FONT_METRICS,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          boxSizing: "border-box",
          width: "100%",
          maxWidth: "1320px",
          minHeight: "100vh",
          margin: "0 auto",
          padding: "1.25rem",
          display: "flex",
          flexWrap: "wrap",
          gap: "1.25rem",
          alignItems: "stretch",
        }}
      >
        {/* Sidebar Navigasi Full Height Sampai Bawah */}
        <aside
          aria-label="Sidebar Navigasi"
          style={{
            boxSizing: "border-box",
            flex: "1 1 245px",
            maxWidth: "280px",
            borderRadius: "16px",
            padding: "1.35rem 1.25rem",
            background: THEME.sidebarBg,
            border: `1px solid ${THEME.sidebarBorder}`,
            color: "#f8fafc",
            boxShadow: "0 12px 28px rgba(13, 23, 20, 0.22)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: "1rem",
          }}
        >
          <div
            style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}
          >
            <div
              style={{
                paddingBottom: "1rem",
                marginBottom: "0.45rem",
                borderBottom: `1px solid ${THEME.sidebarBorder}`,
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
              }}
            >
              <LambangAwd size={64} />
              <div>
                <h1
                  style={{
                    margin: 0,
                    fontSize: "1.12rem",
                    color: THEME.goldSoft,
                    fontFamily: FONT_BANNER,
                    lineHeight: 1.2,
                  }}
                >
                  Kandang AWD Farm
                </h1>
                <span
                  style={{
                    fontSize: "0.72rem",
                    color: "#cbd5e1",
                    letterSpacing: "0.04em",
                  }}
                >
                  Artha Widyadhana Farm
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setInfoMsg(null);
                setActiveSlide("dashboard");
              }}
              style={sidebarBtnStyle("dashboard")}
            >
              <span>Dashboard</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setInfoMsg(null);
                setActiveSlide("input");
              }}
              style={sidebarBtnStyle("input")}
            >
              <span>Input Data Sapi</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setInfoMsg(null);
                setActiveSlide("data");
              }}
              style={sidebarBtnStyle("data")}
            >
              <span>Data Semua Sapi</span>
              <span
                style={{
                  padding: "0.1rem 0.5rem",
                  borderRadius: "999px",
                  fontSize: "0.75rem",
                  background:
                    activeSlide === "data"
                      ? THEME.gold
                      : "rgba(255, 255, 255, 0.12)",
                  color: activeSlide === "data" ? "#111827" : "#f8fafc",
                  fontWeight: 700,
                }}
              >
                {dataTernak.length}
              </span>
            </button>
          </div>

          <div
            style={{
              paddingTop: "0.9rem",
              borderTop: `1px solid ${THEME.sidebarBorder}`,
            }}
          >
            <button
              type="button"
              onClick={handleLogout}
              style={{
                width: "100%",
                padding: "0.7rem 0.9rem",
                borderRadius: "9px",
                border: "1px solid rgba(248, 113, 113, 0.35)",
                background: "rgba(185, 28, 28, 0.22)",
                color: "#fecaca",
                fontWeight: 700,
                fontSize: "0.88rem",
                cursor: "pointer",
              }}
            >
              Logout
            </button>
          </div>
        </aside>

        {/* Area Konten Utama Full Height */}
        <main
          style={{
            flex: "999 1 560px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {errorMsg && (
            <div
              role="alert"
              style={{
                background: "#fee2e2",
                color: "#991b1b",
                padding: "0.75rem 1rem",
                borderRadius: "8px",
                marginBottom: "1rem",
              }}
            >
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div
              style={{
                background: "#dcfce7",
                color: "#166534",
                padding: "0.75rem 1rem",
                borderRadius: "8px",
                marginBottom: "1rem",
              }}
            >
              {infoMsg}
            </div>
          )}

          {/* SLIDE 2: DASHBOARD */}
          {activeSlide === "dashboard" && (
            <section style={{ display: "grid", gap: "1.25rem", flex: 1 }}>
              <div
                style={{
                  ...cardStyle,
                  fontFamily: FONT_BANNER,
                  background: THEME.panelCream,
                  borderLeft: `5px solid ${THEME.gold}`,
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "1.15rem",
                }}
              >
                <LambangAwd size={88} />
                <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: "1.3rem",
                      color: THEME.ink,
                      fontFamily: FONT_BANNER,
                    }}
                  >
                    Selamat Datang di Kandang AWD Farm
                  </h2>
                  <p
                    style={{
                      margin: "0.5rem 0 0",
                      color: "#334155",
                      fontSize: "0.95rem",
                      lineHeight: 1.65,
                      fontFamily: FONT_BANNER,
                    }}
                  >
                    <strong>Kandang AWD Farm</strong> bergerak di bidang
                    penggemukan sapi potong dengan fokus pada kontrol
                    pertumbuhan bobot, kesehatan dan status ternak (penggemukan,
                    siap panen, hingga terjual), serta pencatatan riwayat
                    penimbangan berkala agar performa tiap sapi terukur dari
                    awal masuk hingga akhir masa penggemukan.
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "1rem",
                  fontFamily: FONT_METRICS,
                }}
              >
                <div
                  style={{
                    ...cardStyle,
                    background: THEME.panelSage,
                    borderTop: `4px solid ${THEME.forest}`,
                  }}
                >
                  <div style={{ fontSize: "0.85rem", color: THEME.muted }}>
                    Populasi Aktif
                  </div>
                  <div
                    style={{
                      fontSize: "1.8rem",
                      fontWeight: 700,
                      marginTop: "0.3rem",
                      color: THEME.ink,
                    }}
                  >
                    {statistik.totalPopulasi} Ekor
                  </div>
                </div>

                <div
                  style={{
                    ...cardStyle,
                    background: THEME.panelGoldTint,
                    borderTop: `4px solid ${THEME.gold}`,
                  }}
                >
                  <div style={{ fontSize: "0.85rem", color: THEME.muted }}>
                    Rata-rata Bobot Terkini
                  </div>
                  <div
                    style={{
                      fontSize: "1.8rem",
                      fontWeight: 700,
                      marginTop: "0.3rem",
                      color: THEME.ink,
                    }}
                  >
                    {statistik.avgBobot} kg
                  </div>
                </div>

                <div
                  style={{
                    ...cardStyle,
                    background: THEME.panelCharcoalTint,
                    borderTop: "4px solid #2b3a34",
                  }}
                >
                  <div style={{ fontSize: "0.85rem", color: THEME.muted }}>
                    Rata-rata ADG Terakhir
                  </div>
                  <div
                    style={{
                      fontSize: "1.8rem",
                      fontWeight: 700,
                      marginTop: "0.3rem",
                      color: THEME.ink,
                    }}
                  >
                    {statistik.avgAdg} kg/hr
                  </div>
                </div>

                <div
                  style={{
                    ...cardStyle,
                    background:
                      "linear-gradient(135deg, #f3faf5 0%, #e1efe6 100%)",
                    borderTop: "4px solid #15803d",
                  }}
                >
                  <div style={{ fontSize: "0.85rem", color: THEME.muted }}>
                    Siap Panen (≥{TARGET_BOBOT_PANEN} kg)
                  </div>
                  <div
                    style={{
                      fontSize: "1.8rem",
                      fontWeight: 700,
                      marginTop: "0.3rem",
                      color: "#15803d",
                    }}
                  >
                    {statistik.siapPanenCount} Ekor
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
                  gap: "1.25rem",
                  alignItems: "stretch",
                }}
              >
                <div
                  style={{
                    ...cardStyle,
                    fontFamily: FONT_CHART,
                    background: THEME.panelSage,
                    borderTop: `3px solid ${THEME.forest}`,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <GrafikBobotTernak items={dataTernak} />
                  <div
                    style={{
                      marginTop: "0.85rem",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                      fontSize: "0.78rem",
                      color: THEME.muted,
                    }}
                  >
                    <span>Penggemukan: {statistik.penggemukanCount} ekor</span>
                    <span>Siap Panen: {statistik.siapPanenCount} ekor</span>
                    <span>Terjual: {statistik.terjualCount} ekor</span>
                  </div>
                </div>

                <div
                  style={{
                    ...cardStyle,
                    fontFamily: FONT_COMPOSITION,
                    background: THEME.panelCream,
                    borderTop: `3px solid ${THEME.gold}`,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <h3
                      style={{
                        marginTop: 0,
                        fontSize: "1.12rem",
                        color: THEME.ink,
                        fontFamily: FONT_COMPOSITION,
                      }}
                    >
                      Komposisi Ras & Akses Cepat
                    </h3>
                    <p
                      style={{
                        color: THEME.muted,
                        fontSize: "0.92rem",
                        lineHeight: 1.55,
                        marginTop: "0.25rem",
                        fontFamily: FONT_COMPOSITION,
                      }}
                    >
                      Pantau komposisi jenis sapi yang dipelihara serta langsung
                      buka menu pencatatan atau daftar populasi lengkap.
                    </p>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "0.45rem",
                        marginBottom: "1.15rem",
                      }}
                    >
                      {statistik.rasList.length === 0 ? (
                        <span
                          style={{ fontSize: "0.85rem", color: THEME.muted }}
                        >
                          Belum ada data ras sapi.
                        </span>
                      ) : (
                        statistik.rasList.map(([ras, jumlah]) => (
                          <span
                            key={ras}
                            style={{
                              padding: "0.3rem 0.72rem",
                              borderRadius: "999px",
                              background: "#ffffff",
                              border: `1px solid ${THEME.cardBorder}`,
                              color: THEME.ink,
                              fontSize: "0.82rem",
                              fontWeight: 600,
                            }}
                          >
                            {ras}: {jumlah} ekor
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "0.75rem",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveSlide("input")}
                      style={{
                        padding: "0.65rem 1.1rem",
                        borderRadius: "8px",
                        border: `1px solid ${THEME.gold}`,
                        background: THEME.sidebarBg,
                        color: THEME.goldSoft,
                        fontWeight: 600,
                        fontFamily: FONT_COMPOSITION,
                        cursor: "pointer",
                      }}
                    >
                      + Input Data Sapi
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSlide("data")}
                      style={{
                        padding: "0.65rem 1.1rem",
                        borderRadius: "8px",
                        border: `1px solid ${THEME.cardBorder}`,
                        background: "#ffffff",
                        color: THEME.ink,
                        fontWeight: 600,
                        fontFamily: FONT_COMPOSITION,
                        cursor: "pointer",
                      }}
                    >
                      Lihat Data Semua Sapi →
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SLIDE 3: INPUT DATA SAPI AWAL & PENIMBANGAN (MEMANJANG FULL SAMPAI BAWAH) */}
          {activeSlide === "input" && (
            <section
              style={{
                flex: 1,
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
                gap: "1.25rem",
                alignItems: "stretch",
              }}
            >
              <form
                onSubmit={handleTambahTernak}
                style={{
                  ...cardStyle,
                  fontFamily: FONT_INPUT_LEFT,
                  background: THEME.panelCream,
                  borderTop: `4px solid ${THEME.gold}`,
                  borderLeft: `3px solid ${THEME.gold}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "1.25rem",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.5rem",
                      marginBottom: "0.35rem",
                    }}
                  >
                    <h2
                      style={{
                        margin: 0,
                        fontSize: "1.18rem",
                        color: THEME.ink,
                        fontFamily: FONT_INPUT_LEFT,
                      }}
                    >
                      Input Data Sapi Awal
                    </h2>
                    <span
                      style={{
                        fontSize: "0.72rem",
                        fontFamily: FONT_METRICS,
                        fontWeight: 700,
                        color: THEME.goldDark,
                        background: "#fff8e1",
                        border: "1px solid #e6c767",
                        padding: "0.18rem 0.55rem",
                        borderRadius: "999px",
                      }}
                    >
                      BAKALAN MASUK
                    </span>
                  </div>
                  <p
                    style={{
                      marginTop: 0,
                      marginBottom: "1.25rem",
                      fontSize: "0.88rem",
                      color: THEME.muted,
                      fontFamily: FONT_INPUT_LEFT,
                    }}
                  >
                    Pencatatan sapi baru saat masuk kandang AWD Farm
                  </p>
                  <div style={{ display: "grid", gap: "1rem" }}>
                    <label
                      style={{
                        display: "grid",
                        gap: "0.35rem",
                        fontSize: "0.92rem",
                        color: "#1e293b",
                      }}
                    >
                      Nomor Tag
                      <input
                        type="text"
                        placeholder="Contoh: AWD-001"
                        value={nomorTag}
                        onChange={(e) => setNomorTag(e.target.value)}
                        style={{ ...inputStyle, fontFamily: FONT_INPUT_LEFT }}
                      />
                    </label>
                    <label
                      style={{
                        display: "grid",
                        gap: "0.35rem",
                        fontSize: "0.92rem",
                        color: "#1e293b",
                      }}
                    >
                      Jenis / Ras Sapi
                      <input
                        type="text"
                        value={rasSapi}
                        onChange={(e) => setRasSapi(e.target.value)}
                        style={{ ...inputStyle, fontFamily: FONT_INPUT_LEFT }}
                      />
                    </label>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(135px, 1fr))",
                        gap: "0.85rem",
                      }}
                    >
                      <label
                        style={{
                          display: "grid",
                          gap: "0.35rem",
                          fontSize: "0.92rem",
                          color: "#1e293b",
                          minWidth: 0,
                        }}
                      >
                        Bobot Awal (kg)
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          placeholder="320"
                          value={bobotAwal}
                          onChange={(e) => setBobotAwal(e.target.value)}
                          style={{ ...inputStyle, fontFamily: FONT_INPUT_LEFT }}
                        />
                      </label>
                      <label
                        style={{
                          display: "grid",
                          gap: "0.35rem",
                          fontSize: "0.92rem",
                          color: "#1e293b",
                          minWidth: 0,
                        }}
                      >
                        Tanggal Masuk
                        <input
                          type="date"
                          value={tanggalMasuk}
                          onChange={(e) => setTanggalMasuk(e.target.value)}
                          style={{ ...inputStyle, fontFamily: FONT_INPUT_LEFT }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    padding: "0.78rem 1rem",
                    borderRadius: "8px",
                    border: `1px solid ${THEME.gold}`,
                    background: THEME.sidebarBg,
                    color: THEME.goldSoft,
                    fontWeight: 600,
                    fontSize: "0.95rem",
                    fontFamily: FONT_INPUT_LEFT,
                    cursor: submitting ? "not-allowed" : "pointer",
                  }}
                >
                  {submitting ? "Menyimpan..." : "Simpan Data Sapi Awal"}
                </button>
              </form>

              <form
                onSubmit={handleTambahTimbang}
                style={{
                  ...cardStyle,
                  fontFamily: FONT_INPUT_RIGHT,
                  background: THEME.panelSage,
                  borderTop: `4px solid ${THEME.forest}`,
                  borderLeft: `3px solid ${THEME.forest}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "1.25rem",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.5rem",
                      marginBottom: "0.35rem",
                    }}
                  >
                    <h2
                      style={{
                        margin: 0,
                        fontSize: "1.08rem",
                        color: THEME.ink,
                        fontFamily: FONT_INPUT_RIGHT,
                      }}
                    >
                      Input Bobot Akhir & ADG
                    </h2>
                    <span
                      style={{
                        fontSize: "0.72rem",
                        fontFamily: FONT_METRICS,
                        fontWeight: 700,
                        color: THEME.forest,
                        background: "#dcfce7",
                        border: "1px solid #86efac",
                        padding: "0.18rem 0.55rem",
                        borderRadius: "999px",
                      }}
                    >
                      AUTO ADG
                    </span>
                  </div>
                  <p
                    style={{
                      marginTop: 0,
                      marginBottom: "1.25rem",
                      fontSize: "0.82rem",
                      color: THEME.muted,
                      fontFamily: FONT_INPUT_RIGHT,
                    }}
                  >
                    Pembaruan bobot terkini & perhitungan ADG otomatis
                  </p>
                  <div style={{ display: "grid", gap: "1rem" }}>
                    <label
                      style={{
                        display: "grid",
                        gap: "0.35rem",
                        fontSize: "0.88rem",
                        color: "#1e293b",
                      }}
                    >
                      Pilih Ternak (Nomor Tag)
                      <select
                        value={timbangTernakId}
                        onChange={(e) => setTimbangTernakId(e.target.value)}
                        style={{ ...inputStyle, fontFamily: FONT_INPUT_RIGHT }}
                      >
                        {dataTernak.length === 0 && (
                          <option value="">Belum ada data ternak</option>
                        )}
                        {dataTernak.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nomor_tag} — {t.ras_sapi} (Bobot kini:{" "}
                            {t.bobot_terkini ?? t.bobot_awal} kg)
                          </option>
                        ))}
                      </select>
                    </label>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(135px, 1fr))",
                        gap: "0.85rem",
                      }}
                    >
                      <label
                        style={{
                          display: "grid",
                          gap: "0.35rem",
                          fontSize: "0.88rem",
                          color: "#1e293b",
                          minWidth: 0,
                        }}
                      >
                        Bobot Terkini / Akhir (kg)
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          placeholder="355"
                          value={bobotTerkini}
                          onChange={(e) => setBobotTerkini(e.target.value)}
                          style={{
                            ...inputStyle,
                            fontFamily: FONT_INPUT_RIGHT,
                          }}
                        />
                      </label>
                      <label
                        style={{
                          display: "grid",
                          gap: "0.35rem",
                          fontSize: "0.88rem",
                          color: "#1e293b",
                          minWidth: 0,
                        }}
                      >
                        Tanggal Timbang
                        <input
                          type="date"
                          value={tanggalTimbang}
                          onChange={(e) => setTanggalTimbang(e.target.value)}
                          style={{
                            ...inputStyle,
                            fontFamily: FONT_INPUT_RIGHT,
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || dataTernak.length === 0}
                  style={{
                    width: "100%",
                    padding: "0.78rem 1rem",
                    borderRadius: "8px",
                    border: "none",
                    background: `linear-gradient(135deg, ${THEME.forest} 0%, ${THEME.forestDark} 100%)`,
                    color: THEME.goldSoft,
                    fontWeight: 600,
                    fontSize: "0.92rem",
                    fontFamily: FONT_INPUT_RIGHT,
                    cursor:
                      submitting || dataTernak.length === 0
                        ? "not-allowed"
                        : "pointer",
                  }}
                >
                  {submitting ? "Menghitung..." : "Simpan Bobot & Hitung ADG"}
                </button>
              </form>
            </section>
          )}

          {/* SLIDE 4: DATA SEMUA SAPI */}
          {activeSlide === "data" && (
            <section
              style={{
                ...cardStyle,
                flex: 1,
                background: "linear-gradient(145deg, #fffdf8 0%, #f3f7f4 100%)",
                borderTop: `4px solid ${THEME.gold}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.75rem",
                  marginBottom: "1rem",
                }}
              >
                <h2
                  style={{
                    margin: 0,
                    fontSize: "1.15rem",
                    color: THEME.ink,
                    fontFamily: FONT_BANNER,
                  }}
                >
                  Daftar Populasi & Data Semua Sapi
                </h2>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "0.5rem",
                    alignItems: "center",
                  }}
                >
                  <button
                    type="button"
                    onClick={handleEksporRekapCsv}
                    style={{
                      padding: "0.5rem 0.75rem",
                      borderRadius: "6px",
                      border: `1px solid ${THEME.gold}`,
                      background: "#fef9e7",
                      color: THEME.goldDark,
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Ekspor Rekap CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleEksporRiwayatCsv}
                    style={{
                      padding: "0.5rem 0.75rem",
                      borderRadius: "6px",
                      border: `1px solid ${THEME.forest}`,
                      background: "#edf6f0",
                      color: THEME.forest,
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Ekspor Riwayat Timbang CSV
                  </button>
                  <input
                    type="text"
                    placeholder="Cari tag, ras, atau status..."
                    value={searchTag}
                    onChange={(e) => setSearchTag(e.target.value)}
                    style={{ ...inputStyle, width: "auto", minWidth: "200px" }}
                  />
                </div>
              </div>

              {loading ? (
                <p style={{ color: "#334155" }}>Memuat data...</p>
              ) : filteredTernak.length === 0 ? (
                <p style={{ color: THEME.muted }}>
                  Belum ada data ternak yang cocok.
                </p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: "0.9rem",
                      color: THEME.ink,
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          borderBottom: `2px solid ${THEME.cardBorder}`,
                          background: "rgba(212, 175, 55, 0.08)",
                          textAlign: "left",
                        }}
                      >
                        <th style={{ padding: "0.6rem" }}>Nomor Tag</th>
                        <th style={{ padding: "0.6rem" }}>Ras</th>
                        <th style={{ padding: "0.6rem" }}>Bobot Awal</th>
                        <th style={{ padding: "0.6rem" }}>Bobot Terkini</th>
                        <th style={{ padding: "0.6rem" }}>ADG Terakhir</th>
                        <th style={{ padding: "0.6rem" }}>Status</th>
                        <th style={{ padding: "0.6rem" }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTernak.map((t) => {
                        const badgeBg =
                          t.status === "Siap Panen"
                            ? "#dcfce7"
                            : t.status === "Terjual"
                              ? "#e2e8f0"
                              : "#fef9c7";
                        const badgeColor =
                          t.status === "Siap Panen"
                            ? "#166534"
                            : t.status === "Terjual"
                              ? "#334155"
                              : "#92400e";

                        return (
                          <tr
                            key={t.id}
                            style={{ borderBottom: "1px solid #ece8de" }}
                          >
                            <td style={{ padding: "0.6rem", fontWeight: 600 }}>
                              {t.nomor_tag}
                            </td>
                            <td style={{ padding: "0.6rem" }}>{t.ras_sapi}</td>
                            <td style={{ padding: "0.6rem" }}>
                              {t.bobot_awal} kg
                            </td>
                            <td style={{ padding: "0.6rem", fontWeight: 600 }}>
                              {t.bobot_terkini} kg
                            </td>
                            <td
                              style={{
                                padding: "0.6rem",
                                fontFamily: FONT_CHART,
                              }}
                            >
                              {t.adg_terakhir !== null &&
                              t.adg_terakhir !== undefined
                                ? `${t.adg_terakhir} kg/hr`
                                : "-"}
                            </td>
                            <td style={{ padding: "0.6rem" }}>
                              <select
                                aria-label={`Status ${t.nomor_tag}`}
                                disabled={submitting}
                                value={t.status}
                                onChange={(e) =>
                                  handleUbahStatus(
                                    t,
                                    e.target.value as StatusTernak,
                                  )
                                }
                                style={{
                                  padding: "0.25rem 0.5rem",
                                  borderRadius: "999px",
                                  fontSize: "0.8rem",
                                  fontWeight: 600,
                                  border: "1px solid #cbd5e1",
                                  background: badgeBg,
                                  color: badgeColor,
                                  cursor: submitting
                                    ? "not-allowed"
                                    : "pointer",
                                }}
                              >
                                <option value="Penggemukan">Penggemukan</option>
                                <option value="Siap Panen">Siap Panen</option>
                                <option value="Terjual">Terjual</option>
                              </select>
                            </td>
                            <td
                              style={{
                                padding: "0.6rem",
                                display: "flex",
                                gap: "0.4rem",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedTernakId(t.id)}
                                style={{
                                  padding: "0.3rem 0.6rem",
                                  borderRadius: "5px",
                                  border: "1px solid #cbd5e1",
                                  background: "#ffffff",
                                  color: THEME.ink,
                                  cursor: "pointer",
                                }}
                              >
                                Riwayat
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => handleHapusTernak(t)}
                                style={{
                                  padding: "0.3rem 0.6rem",
                                  borderRadius: "5px",
                                  border: "none",
                                  background: "#fee2e2",
                                  color: "#991b1b",
                                  cursor: submitting
                                    ? "not-allowed"
                                    : "pointer",
                                }}
                              >
                                Hapus
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedTernak && (
                <div
                  style={{
                    marginTop: "1.25rem",
                    padding: "1rem",
                    background: "#faf8f2",
                    borderRadius: "8px",
                    border: `1px solid ${THEME.cardBorder}`,
                    color: THEME.ink,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: "1rem" }}>
                      Riwayat Penimbangan — {selectedTernak.nomor_tag} (
                      {selectedTernak.ras_sapi}) | Kenaikan:{" "}
                      {(
                        Number(
                          selectedTernak.bobot_terkini ??
                            selectedTernak.bobot_awal,
                        ) - Number(selectedTernak.bobot_awal)
                      ).toFixed(1)}{" "}
                      kg
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSelectedTernakId(null)}
                      style={{
                        padding: "0.25rem 0.5rem",
                        borderRadius: "5px",
                        border: "1px solid #cbd5e1",
                        background: "#ffffff",
                        color: THEME.ink,
                        cursor: "pointer",
                      }}
                    >
                      Tutup
                    </button>
                  </div>
                  <ul style={{ marginTop: "0.65rem", paddingLeft: "1.25rem" }}>
                    {(selectedTernak.riwayat_timbang ?? []).map((log) => (
                      <li
                        key={log.id}
                        style={{
                          marginBottom: "0.45rem",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "0.75rem",
                        }}
                      >
                        <span>
                          <strong>{log.tanggal_timbang}</strong>:{" "}
                          {log.bobot_terkini} kg{" "}
                          {log.adg !== null
                            ? `(ADG: ${log.adg} kg/hari)`
                            : "(Bobot awal)"}
                        </span>
                        {log.adg !== null && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              handleHapusLogTimbang(selectedTernak, log)
                            }
                            style={{
                              padding: "0.2rem 0.5rem",
                              borderRadius: "4px",
                              border: "none",
                              background: "#fee2e2",
                              color: "#991b1b",
                              fontSize: "0.78rem",
                              cursor: submitting ? "not-allowed" : "pointer",
                            }}
                          >
                            Hapus Log
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
