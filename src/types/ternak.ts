export type StatusTernak = "Penggemukan" | "Siap Panen" | "Terjual";

export interface RiwayatTimbang {
  id: string;
  ternak_id: string;
  tanggal_timbang: string;
  bobot_terkini: number;
  adg: number | null;
  created_at: string;
}

export interface Ternak {
  id: string;
  nomor_tag: string;
  ras_sapi: string;
  bobot_awal: number;
  tanggal_masuk: string;
  status: StatusTernak;
  created_at: string;
  bobot_terkini?: number;
  adg_terakhir?: number | null;
  riwayat_timbang?: RiwayatTimbang[];
}
