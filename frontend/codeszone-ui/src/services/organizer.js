import api from "./api";

export const ORG_TYPES = ["COLLEGE", "UNIVERSITY", "SCHOOL", "IT_COMPANY", "STARTUP", "COACHING_INSTITUTE", "INDIVIDUAL_EDUCATOR", "OTHER"];
export const DOC_TYPES = ["COLLEGE_ID", "EMPLOYEE_ID", "AUTHORIZATION_LETTER", "BUSINESS_REGISTRATION", "IDENTITY_DOCUMENT"];
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const getMyApplication = () => api.get("/organizer/application").then((r) => r.data);

export const submitApplication = (formData) =>
  api.post("/organizer/application", formData, { headers: { "Content-Type": "multipart/form-data" } }).then((r) => r.data);

export const deleteApplication = () => api.delete("/organizer/application").then((r) => r.data);

export const checkCreateAccess = () => api.get("/assessments/create-access");

// Documents have no public URL: they are fetched with the login token and saved from memory.
export async function downloadDocument(path, filename) {
  const res = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
