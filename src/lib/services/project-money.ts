/** What a technician's page receives: the project without the shop's money. */
export function hideProjectMoney<T extends { totalValue: string; remaining: string }>(role: string, project: T): T {
  return role === "technician" ? { ...project, totalValue: "0", remaining: "0" } : project;
}
