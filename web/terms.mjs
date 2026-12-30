export const termsDate = "30 December 2026";
export function termsSections(cloud) {
  if (cloud) return [
    ["Using Momentum", "Use your own account and protect access to it. If you need a parent’s or guardian’s permission, review these terms together and get their approval before joining."],
    ["Training safely", "Exercise carries a risk of injury. Check each movement and weight before starting. Stop if you feel pain or become unwell. AI suggestions can be wrong and cannot replace professional medical advice."],
    ["Respecting others", "Do not access another person’s records, bypass limits, disrupt the service or submit unlawful material. We may restrict access for abuse, safety or legal reasons."],
    ["Your content", "You keep your rights to your entries. Share only content you have permission to use. You allow us to process it to provide, protect and recover the features you use."],
    ["Your account", "Keep copies of important records. Signing out leaves your account intact. To request deletion, open Help center → Contact us. Deletion may be irreversible."],
    ["Availability and legal rights", "Features and availability may change. We cannot guarantee uninterrupted access, recovery or fitness results. Where permitted by law, we exclude liability for indirect or consequential losses. Your mandatory legal rights remain unchanged."]
  ];
  return [
    ["Purpose and eligibility", "Momentum " + (cloud ? "Cloud" : "Personal") + " provides personal fitness planning, tracking and journaling. If you need a parent or legal guardian’s permission, review these terms with them and obtain their approval before signing in or sharing personal information. If you disagree, stop using the service."],
    ["Exercise and health", "Training carries a risk of injury. Guides and AI suggestions are general information. They cannot assess your form, health or surroundings and do not replace professional care. Review each movement, load and rest period. Stop if you feel pain or become unwell. Seek qualified advice when unsure. For emergencies, contact local emergency services."],
    ["Account and acceptable use", "Protect your sign-in and use your own account. Do not access other people’s records, bypass limits, interfere with the service, run abusive automation or submit unlawful material. Access may be restricted to protect users, address abuse or comply with law. You may request review of a restriction."],
    ["Your content", "You retain your rights to your entries. Provide only information you are entitled to share. You authorize the processing needed to operate the features you use, including storage, sync where enabled, security and recovery. Keep independent copies of important records."],
    ["Storage and access", "The host PC stores accounts and training data. Ask the PC owner about access, backups or deletion. Keep exports secure."],
    ["AI and voice", "The host PC processes AI requests and selected context. Voice input may use your browser’s speech provider. Do not put secrets in chat."],
    ["Availability and deletion", "Features, limits and availability may change. Sync and recovery can fail. Signing out does not delete your account. Deletion can be irreversible. Older backups may retain copies until rotation, subject to applicable law."],
    ["Responsibility and legal rights", "To the extent permitted by law, the service is provided as available without guarantees of particular results, uninterrupted access or error-free advice. To that extent the operator excludes liability for indirect or consequential losses. Nothing here limits rights, remedies or liability that the law does not allow us to exclude."],
    ["Changes and concerns", "Review the revision date when terms change. Material changes may require renewed agreement where applicable. Raise problems with the " + (cloud ? "site operator" : "PC owner") + " using the date and a brief description. Do not send passwords, journal text or sign-in codes. You retain the right to seek legal remedies and contact the relevant authorities."],
  ];
}
