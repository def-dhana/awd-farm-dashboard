import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";
import type { RiwayatTimbang, StatusTernak, Ternak } from "./types/ternak";

const TARGET_BOBOT_PANEN = 450;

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

export default function App() {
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
  const [tanggalMasuk, setTanggalMasuk] = useState<string>(
    new Date().toISOString().split("T")[0],
  );

  const [timbangTernakId, setTimbangTernakId] = useState<string>("");
  const [bobotTerkini, setBobotTerkini] = useState<string>("");
  const [tanggalTimbang, setTanggalTimbang] = useState<string>(
    new Date().toISOString().split("T")[0],
  );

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
      setErrorMsg(error.message);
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
    if (!timbangTernakId && formatted.length > 0) {
      setTimbangTernakId(formatted[0].id);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchTernak();
  }, []);

  async function handleTambahTernak(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const bobotNum = parseFloat(bobotAwal);
    if (
      !nomorTag.trim() ||
      !rasSapi.trim() ||
      isNaN(bobotNum) ||
      bobotNum <= 0
    ) {
      setErrorMsg("Lengkapi nomor tag, ras sapi, dan bobot awal yang valid.");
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
      setErrorMsg(error?.message ?? "Gagal menambahkan data ternak.");
      setSubmitting(false);
      return;
    }

    await supabase.from("riwayat_timbang").insert({
      ternak_id: created.id,
      tanggal_timbang: tanggalMasuk,
      bobot_terkini: bobotNum,
      adg: null,
    });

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

    const bobotBaru = parseFloat(bobotTerkini);
    if (!timbangTernakId || isNaN(bobotBaru) || bobotBaru <= 0) {
      setErrorMsg("Pilih ternak dan masukkan bobot terkini yang valid.");
      return;
    }

    const targetTernak = dataTernak.find((t) => t.id === timbangTernakId);
    if (!targetTernak) return;

    setSubmitting(true);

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

    const msPerDay = 1000 * 60 * 60 * 24;
    const selisihHari = Math.max(
      1,
      Math.round(
        (new Date(tanggalTimbang).getTime() - new Date(prevDateStr).getTime()) /
          msPerDay,
      ),
    );
    const calculatedAdg = Number(
      ((bobotBaru - prevWeight) / selisihHari).toFixed(3),
    );

    const { error: timbangError } = await supabase
      .from("riwayat_timbang")
      .insert({
        ternak_id: targetTernak.id,
        tanggal_timbang: tanggalTimbang,
        bobot_terkini: bobotBaru,
        adg: calculatedAdg,
      });

    if (timbangError) {
      setErrorMsg(timbangError.message);
      setSubmitting(false);
      return;
    }

    const nextStatus: StatusTernak =
      targetTernak.status === "Terjual"
        ? "Terjual"
        : bobotBaru >= TARGET_BOBOT_PANEN
          ? "Siap Panen"
          : targetTernak.status;

    await supabase
      .from("ternak")
      .update({ status: nextStatus })
      .eq("id", targetTernak.id);

    setBobotTerkini("");
    setInfoMsg(
      `Penimbangan ${targetTernak.nomor_tag} tersimpan (${bobotBaru} kg | ADG: ${calculatedAdg} kg/hari).`,
    );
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
      setErrorMsg(delError.message);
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

    const msPerDay = 1000 * 60 * 60 * 24;
    let prevWeight = Number(ternakItem.bobot_awal);
    let prevDateStr = ternakItem.tanggal_masuk;

    for (let i = 0; i < remainingAsc.length; i++) {
      const currentLog = remainingAsc[i];
      const currentWeight = Number(currentLog.bobot_terkini);
      const isInitialBaseline =
        i === 0 &&
        currentLog.adg === null &&
        currentLog.tanggal_timbang === ternakItem.tanggal_masuk;

      const newAdg = isInitialBaseline
        ? null
        : Number(
            (
              (currentWeight - prevWeight) /
              Math.max(
                1,
                Math.round(
                  (new Date(currentLog.tanggal_timbang).getTime() -
                    new Date(prevDateStr).getTime()) /
                    msPerDay,
                ),
              )
            ).toFixed(3),
          );

      await supabase
        .from("riwayat_timbang")
        .update({ adg: newAdg })
        .eq("id", currentLog.id);

      prevWeight = currentWeight;
      prevDateStr = currentLog.tanggal_timbang;
    }

    setInfoMsg(
      `Log timbang ${logItem.tanggal_timbang} dihapus & ADG ${ternakItem.nomor_tag} diperbarui.`,
    );
    setSubmitting(false);
    await fetchTernak();
  }

  async function handleUbahStatus(item: Ternak, nextStatus: StatusTernak) {
    setErrorMsg(null);
    setInfoMsg(null);

    const { error } = await supabase
      .from("ternak")
      .update({ status: nextStatus })
      .eq("id", item.id);

    if (error) {
      setErrorMsg(error.message);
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

    const { error } = await supabase.from("ternak").delete().eq("id", item.id);
    if (error) {
      setErrorMsg(error.message);
      return;
    }

    if (selectedTernakId === item.id) {
      setSelectedTernakId(null);
    }
    setInfoMsg(`Data ternak ${item.nomor_tag} telah dihapus.`);
    await fetchTernak();
  }

  function handleEksporRekapCsv() {
    if (dataTernak.length === 0) {
      setErrorMsg("Belum ada data ternak untuk diekspor.");
      return;
    }

    const today = new Date().toISOString().split("T")[0];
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

    const today = new Date().toISOString().split("T")[0];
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
      .filter((v): v is number => v !== null && v !== undefined && !isNaN(v));
    const avgAdg =
      adgList.length > 0
        ? (adgList.reduce((a, b) => a + b, 0) / adgList.length).toFixed(3)
        : "0.000";

    const siapPanenCount = aktif.filter(
      (t) => t.status === "Siap Panen",
    ).length;

    return { totalPopulasi, avgBobot, avgAdg, siapPanenCount };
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
    border: "1px solid #e5e7eb",
    borderRadius: "10px",
    padding: "1rem",
    background: "#ffffff",
    color: "#111827",
  };

  const inputStyle = {
    padding: "0.5rem",
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    background: "#ffffff",
    color: "#111827",
  };

  return (
    <div
      style={{
        maxWidth: "1120px",
        margin: "0 auto",
        padding: "1.5rem",
        fontFamily: "system-ui, sans-serif",
        color: "#f9fafb",
      }}
    >
      <header style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ margin: 0, fontSize: "1.6rem", color: "#ffffff" }}>
          Kandang AWD Farm — Dashboard Penggemukan Sapi
        </h1>
        <p style={{ margin: "0.25rem 0 0", color: "#cbd5e1" }}>
          Sistem pencatatan bobot, pemantauan ADG, dan status kesiapan panen
          berbasis TypeScript & Supabase
        </p>
      </header>

      {errorMsg && (
        <div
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

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "1rem",
          marginBottom: "1.5rem",
        }}
      >
        <div style={cardStyle}>
          <div style={{ fontSize: "0.85rem", color: "#4b5563" }}>
            Populasi Aktif
          </div>
          <div
            style={{
              fontSize: "1.75rem",
              fontWeight: 700,
              marginTop: "0.25rem",
              color: "#111827",
            }}
          >
            {statistik.totalPopulasi} Ekor
          </div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: "0.85rem", color: "#4b5563" }}>
            Rata-rata Bobot Terkini
          </div>
          <div
            style={{
              fontSize: "1.75rem",
              fontWeight: 700,
              marginTop: "0.25rem",
              color: "#111827",
            }}
          >
            {statistik.avgBobot} kg
          </div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: "0.85rem", color: "#4b5563" }}>
            Rata-rata ADG Terakhir
          </div>
          <div
            style={{
              fontSize: "1.75rem",
              fontWeight: 700,
              marginTop: "0.25rem",
              color: "#111827",
            }}
          >
            {statistik.avgAdg} kg/hr
          </div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: "0.85rem", color: "#4b5563" }}>
            Siap Panen (≥{TARGET_BOBOT_PANEN} kg)
          </div>
          <div
            style={{
              fontSize: "1.75rem",
              fontWeight: 700,
              marginTop: "0.25rem",
              color: "#15803d",
            }}
          >
            {statistik.siapPanenCount} Ekor
          </div>
        </div>
      </section>

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "1rem",
          marginBottom: "1.5rem",
        }}
      >
        <form onSubmit={handleTambahTernak} style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.1rem", color: "#111827" }}>
            Tambah Sapi Baru
          </h2>
          <div style={{ display: "grid", gap: "0.75rem" }}>
            <label
              style={{
                display: "grid",
                gap: "0.25rem",
                fontSize: "0.9rem",
                color: "#1f2937",
              }}
            >
              Nomor Tag
              <input
                type="text"
                placeholder="Contoh: AWD-001"
                value={nomorTag}
                onChange={(e) => setNomorTag(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label
              style={{
                display: "grid",
                gap: "0.25rem",
                fontSize: "0.9rem",
                color: "#1f2937",
              }}
            >
              Jenis / Ras Sapi
              <input
                type="text"
                value={rasSapi}
                onChange={(e) => setRasSapi(e.target.value)}
                style={inputStyle}
              />
            </label>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0.75rem",
              }}
            >
              <label
                style={{
                  display: "grid",
                  gap: "0.25rem",
                  fontSize: "0.9rem",
                  color: "#1f2937",
                }}
              >
                Bobot Awal (kg)
                <input
                  type="number"
                  step="0.1"
                  placeholder="320"
                  value={bobotAwal}
                  onChange={(e) => setBobotAwal(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label
                style={{
                  display: "grid",
                  gap: "0.25rem",
                  fontSize: "0.9rem",
                  color: "#1f2937",
                }}
              >
                Tanggal Masuk
                <input
                  type="date"
                  value={tanggalMasuk}
                  onChange={(e) => setTanggalMasuk(e.target.value)}
                  style={inputStyle}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "0.6rem 1rem",
                borderRadius: "6px",
                border: "none",
                background: "#111827",
                color: "#ffffff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {submitting ? "Menyimpan..." : "Simpan Sapi Baru"}
            </button>
          </div>
        </form>

        <form onSubmit={handleTambahTimbang} style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: "1.1rem", color: "#111827" }}>
            Input Penimbangan Berkala (Hitung ADG)
          </h2>
          <div style={{ display: "grid", gap: "0.75rem" }}>
            <label
              style={{
                display: "grid",
                gap: "0.25rem",
                fontSize: "0.9rem",
                color: "#1f2937",
              }}
            >
              Pilih Ternak (Nomor Tag)
              <select
                value={timbangTernakId}
                onChange={(e) => setTimbangTernakId(e.target.value)}
                style={inputStyle}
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
                gridTemplateColumns: "1fr 1fr",
                gap: "0.75rem",
              }}
            >
              <label
                style={{
                  display: "grid",
                  gap: "0.25rem",
                  fontSize: "0.9rem",
                  color: "#1f2937",
                }}
              >
                Bobot Terkini (kg)
                <input
                  type="number"
                  step="0.1"
                  placeholder="355"
                  value={bobotTerkini}
                  onChange={(e) => setBobotTerkini(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label
                style={{
                  display: "grid",
                  gap: "0.25rem",
                  fontSize: "0.9rem",
                  color: "#1f2937",
                }}
              >
                Tanggal Timbang
                <input
                  type="date"
                  value={tanggalTimbang}
                  onChange={(e) => setTanggalTimbang(e.target.value)}
                  style={inputStyle}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting || dataTernak.length === 0}
              style={{
                padding: "0.6rem 1rem",
                borderRadius: "6px",
                border: "none",
                background: "#15803d",
                color: "#ffffff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {submitting ? "Menghitung..." : "Simpan Timbang & Update ADG"}
            </button>
          </div>
        </form>
      </section>

      <section style={cardStyle}>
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
          <h2 style={{ margin: 0, fontSize: "1.1rem", color: "#111827" }}>
            Daftar Populasi Ternak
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
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#0f172a",
                fontSize: "0.85rem",
                fontWeight: 600,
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
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#0f172a",
                fontSize: "0.85rem",
                fontWeight: 600,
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
              style={{ ...inputStyle, minWidth: "220px" }}
            />
          </div>
        </div>

        {loading ? (
          <p style={{ color: "#374151" }}>Memuat data dari Supabase...</p>
        ) : filteredTernak.length === 0 ? (
          <p style={{ color: "#4b5563" }}>Belum ada data ternak yang cocok.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "0.9rem",
                color: "#111827",
              }}
            >
              <thead>
                <tr
                  style={{
                    borderBottom: "2px solid #e5e7eb",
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
                        ? "#e5e7eb"
                        : "#fef3c7";
                  const badgeColor =
                    t.status === "Siap Panen"
                      ? "#166534"
                      : t.status === "Terjual"
                        ? "#374151"
                        : "#92400e";

                  return (
                    <tr
                      key={t.id}
                      style={{ borderBottom: "1px solid #f3f4f6" }}
                    >
                      <td style={{ padding: "0.6rem", fontWeight: 600 }}>
                        {t.nomor_tag}
                      </td>
                      <td style={{ padding: "0.6rem" }}>{t.ras_sapi}</td>
                      <td style={{ padding: "0.6rem" }}>{t.bobot_awal} kg</td>
                      <td style={{ padding: "0.6rem", fontWeight: 600 }}>
                        {t.bobot_terkini} kg
                      </td>
                      <td style={{ padding: "0.6rem" }}>
                        {t.adg_terakhir !== null && t.adg_terakhir !== undefined
                          ? `${t.adg_terakhir} kg/hr`
                          : "-"}
                      </td>
                      <td style={{ padding: "0.6rem" }}>
                        <select
                          aria-label={`Status ${t.nomor_tag}`}
                          value={t.status}
                          onChange={(e) =>
                            handleUbahStatus(t, e.target.value as StatusTernak)
                          }
                          style={{
                            padding: "0.25rem 0.5rem",
                            borderRadius: "999px",
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            border: "1px solid #d1d5db",
                            background: badgeBg,
                            color: badgeColor,
                            cursor: "pointer",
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
                            border: "1px solid #d1d5db",
                            background: "#f9fafb",
                            color: "#111827",
                            cursor: "pointer",
                          }}
                        >
                          Riwayat
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHapusTernak(t)}
                          style={{
                            padding: "0.3rem 0.6rem",
                            borderRadius: "5px",
                            border: "none",
                            background: "#fee2e2",
                            color: "#991b1b",
                            cursor: "pointer",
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
              background: "#f9fafb",
              borderRadius: "8px",
              border: "1px solid #e5e7eb",
              color: "#111827",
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
                    selectedTernak.bobot_terkini ?? selectedTernak.bobot_awal,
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
                  border: "1px solid #d1d5db",
                  background: "#ffffff",
                  color: "#111827",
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
                    <strong>{log.tanggal_timbang}</strong>: {log.bobot_terkini}{" "}
                    kg{" "}
                    {log.adg !== null
                      ? `(ADG: ${log.adg} kg/hari)`
                      : "(Bobot awal)"}
                  </span>
                  {log.adg !== null && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleHapusLogTimbang(selectedTernak, log)}
                      style={{
                        padding: "0.2rem 0.5rem",
                        borderRadius: "4px",
                        border: "none",
                        background: "#fee2e2",
                        color: "#991b1b",
                        fontSize: "0.78rem",
                        cursor: "pointer",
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
    </div>
  );
}
