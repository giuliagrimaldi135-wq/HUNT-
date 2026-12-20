export function roleFamily(title) {
 const t=String(title||"").toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"");
 if(/visual merchandis|visual merchandiser|visual merchandising/.test(t))return "Visual Merchandising";
 if(/site merchandis|digital merchandis|e.?commerce|online trading|digital commerce/.test(t))return "E-commerce & Digital";
 if(/planning|allocation|demand planner|forecast|inventory planner|stock analyst|stock controller/.test(t))return "Planning & Allocation";
 if(/\\bbuy(er|ing)?\\b|category manager|achat|purchas/.test(t))return "Buying";
 if(/merchandis/.test(t))return "Merchandising";
 if(/product developer|product development|product manager|collection manager|collection development/.test(t))return "Product Management & Development";
 if(/production|sourcing|procurement|supplier|garment technician|pattern maker|modellista|tailor|sarto|sartoria|campionarista|aggiunteria|confezionamento|taglio tessuti/.test(t))return "Production & Sourcing";
 if(/supply chain|logistics|warehouse|distribution/.test(t))return "Supply Chain & Logistics";
 if(/wholesale|b2b|business development|commercial manager|sales operations/.test(t))return "Wholesale & Commercial";
 if(/crm|clienteling|vip relations|client relations|client experience|customer experience|private client/.test(t))return "CRM & Clienteling";
 if(/retail operations|store operations|retail performance|retail excellence|retail manager|store manager|assistant store manager|floor manager|team manager|sales lead|sales supervisor|selling supervisor|department manager|store supervisor|client advisor|style advisor|sales assistant|sales associate|retail sales|stock room associate|stock associate|stock specialist|cashier|concession leader|boutique|store network/.test(t))return "Retail & Retail Operations";
 if(/public relations|\\bpr\\b|communications|events|image events/.test(t))return "PR, Communications & Events";
 if(/marketing|growth|brand manager|consumer engagement/.test(t))return "Marketing & Brand";
 if(/human resources|\\bhr\\b|talent|people partner|people manager/.test(t))return "HR & Talent";
 if(/finance|controll|accounting|legal|treasury|tax/.test(t))return "Finance & Legal";
 if(/data|analytics|business intelligence|insight/.test(t))return "Data & Analytics";
 if(/strategy|project manager|project management|time to market/.test(t))return "Strategy & Project Management";
 if(/facilit|store planning|store design|construction|architect|building services|maintenance coordinator|real estate/.test(t))return "Facilities & Store Development";
 if(/design|creative|designer/.test(t))return "Design & Creative";
 if(/sustainab/.test(t))return "Sustainability";
 if(/technology|\\bit\\b|software developer|engineer/.test(t))return "Technology";
 return null;
}
