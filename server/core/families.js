// Which "block" does an equipment belong to? Staff may type names their own way; these rules recognise the same kind of
// equipment so the public sees one block (for example every desktop and laptop under "Computers").
// Saved records are never changed: this only decides how they are grouped when shown.
// Order matters: the first rule that matches wins, so the look-alikes (screen, server, RAM ...) come before the broad ones.
// To teach the system a new kind of equipment, add one rule here.

// `name` is the normalised name (lower case, letters and digits only); `type` is the equipment type key.
const R = (key, label, category, about, match, extra = {}) => ({ key, label, category, about, match, ...extra });
const re = (rx) => (name) => rx.test(name);

const NOT_A_COMPUTER = /\b(numerical|numeric|controlled|control|cnc|3d|printer|milling|lathe|table|chair|desk|trolley|software|book|books|aided|tomography|vision|scanner|microscope|balance|centrifuge|tester|trainer|kit|network|furniture)\b/;
const LAPTOP = /\b(laptops?|macbooks?|notebook computers?)\b/;
const DESKTOP = /\b(desktops?|computers?|computing systems?|computer systems?|workstations?|imacs?|thin clients?)\b|^(?!.*\d pcs$)(\w+ ){0,2}pcs?$/;

const RULES = [
  R("computer-parts", "Computer parts & accessories", "Computing", "Memory, storage and other computer parts and accessories.", re(/^(computer )?(ram|ssd|hdd|hard disks?|keyboards?|mouse|monitors?|motherboards?|processors?|graphics cards?)( modules?| cards?| drives?)?$/)),
  R("projector-screens", "Projector screens", "Audio-visual", "Screens used with projectors.", re(/\b(projector|projection|lcd)\b.*\bscreens?\b|\bscreens?\b.*\bprojector\b/)),
  R("projectors", "Projectors", "Audio-visual", "Projectors for teaching, demonstrations and presentations.", re(/\bprojectors?\b/)),
  R("servers", "Servers", "Computing & server equipment", "Servers, including GPU servers.", re(/\bservers?\b(?! rack)/)),
  R("development-boards", "Development boards & kits", "Electronics & embedded", "Single-board computers, microcontroller and FPGA boards and their kits.", re(/\b(jetson|raspberry|arduino|fpga|microcontroller|single board|development (boards?|kits?)|dev kits?|developer kits?)\b/)),
  R("wifi-access-points", "Wi-Fi access points", "Networking", "Indoor and outdoor wireless access points.", re(/\b(wi ?fi|access points?|wireless routers?)\b/)),
  R("racks-cabling", "Racks & cabling", "Networking", "Network racks, patch panels and patch cables.", re(/\b(racks?|patch panels?|patch cables?|patch cords?|lan cables?|network cables?|cabling)\b/)),
  R("firewalls-routers", "Firewalls & routers", "Networking", "Firewalls, routers and security gateways.", re(/\b(firewalls?|routers?|security gateways?|services gateway)\b/)),
  R("network-switches", "Network switches", "Networking", "Switches that connect computers and network devices.", (n, t) => /\b(switch|switches)\b/.test(n) && !/\b(board|dip|limit|toggle|relay|selector)\b/.test(n) && t !== "cat_electrical"),
  R("ups", "UPS & power backup", "Furniture & infrastructure", "Uninterruptible power supplies and backup units.", re(/\b(ups|uninterrupted|uninterruptible)\b/)),
  R("mobile-devices", "Mobile phones & tablets", "Computing", "Phones and tablet devices.", re(/\b(smartphones?|iphones?|ipads?|mobile phones?|apple mobiles?|android mobiles?)\b|^mobiles?$/)),
  R("3d-printers", "3D printers", "Mechanical & workshop", "3D printers for prototyping and fabrication.", re(/\b3d printers?\b/)),
  R("printers", "Printers", "Computing", "Document printers.", re(/\bprinters?\b/)),
  R("cameras", "Cameras", "Electronics & embedded", "Cameras and camera modules.", re(/\b(cameras?|webcams?)\b/)),
  R("microscopes", "Microscopes", "Science & laboratory", "Microscopes of all kinds.", re(/\bmicroscopes?\b/)),
  R("articulators", "Dental articulators", "Dental & medical", "Articulators used to reproduce jaw movement.", re(/\barticulators?\b/)),
  R("dental-imaging", "Dental imaging (CBCT / X-ray)", "Dental & medical", "CBCT, panoramic and other dental X-ray imaging units.", (n, t) => /\b(cbct|ceph|cephalometric|opg)\b/.test(n) || (t === "cat_dental" && /\b(x ray|pano|panoramic|radiography)\b/.test(n))),
  R("material-testing", "Material testing instruments", "Measuring & test instruments", "Instruments that test the strength, hardness and other properties of materials.", re(/\b(hardness tester|impact tester|universal testing machine|durometer|roughness tester|penetrometer|gillmore|consistency (measuring )?apparatus|deformation (measurement )?apparatus)\b/)),
  R("oscilloscopes", "Oscilloscopes", "Measuring & test instruments", "Oscilloscopes for viewing electrical signals.", re(/\b(oscilloscopes?|cro|dso)\b/)),
  R("multimeters", "Multimeters", "Measuring & test instruments", "Analog and digital multimeters.", re(/\bmultimeters?\b/)),
  R("signal-generators", "Function & signal generators", "Measuring & test instruments", "Function and signal generators.", re(/\b(function|signal) generators?\b/)),
  R("computers", "Computers", "Computing", "Desktop computers and laptops.", (n) => LAPTOP.test(n) || (DESKTOP.test(n) && !NOT_A_COMPUTER.test(n)),
    { subtypes: ["Desktops", "Laptops"], subtypeOf: (n) => (LAPTOP.test(n) ? "Laptops" : "Desktops") }),
];

/** The family of an equipment name, or null when no rule knows it (it then stays a block of its own). */
function familyOf(nameKey, typeKey) {
  const rule = RULES.find((r) => r.match(nameKey, typeKey));
  return rule ? { ...rule, subtype: rule.subtypeOf ? rule.subtypeOf(nameKey) : null } : null;
}

// For names with no rule: singular and plural spellings still share one block.
const singular = (nameKey) => nameKey.split(" ").map((w) => (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w)).join(" ");

module.exports = { familyOf, singular, RULES };
