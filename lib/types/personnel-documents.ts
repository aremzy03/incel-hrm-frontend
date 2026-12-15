export type PersonnelDocumentCategory =
  | "PASSPORT"
  | "NYSC"
  | "PROOF_OF_ADDRESS"
  | "NEXT_OF_KIN";

export type PersonnelFileDisposition = "inline" | "attachment";

/** File metadata returned on a qualification, certification, or loose document. */
export interface PersonnelFileMeta {
  id: string;
  original_filename: string;
  size: number;
}

export interface QualificationRecord {
  id: string;
  school: string;
  course: string;
  degree: string;
  grade: string;
  start_date: string | null;
  end_date: string | null;
  file: PersonnelFileMeta | null;
}

export interface QualificationWrite {
  school: string;
  course: string;
  degree: string;
  grade: string;
  start_date: string | null;
  end_date: string | null;
}

export interface CertificationRecord {
  id: string;
  institution: string;
  course: string;
  issuing_body: string;
  license_number: string;
  start_date: string | null;
  end_date: string | null;
  file: PersonnelFileMeta | null;
}

export interface CertificationWrite {
  institution: string;
  course: string;
  issuing_body: string;
  license_number: string;
  start_date: string | null;
  end_date: string | null;
}

export interface PersonnelDocumentRecord {
  id: string;
  category: PersonnelDocumentCategory;
  original_filename: string;
  size: number;
  created_at: string | null;
}
