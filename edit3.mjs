import fs from 'node:fs';
const p='src/modules/academic-tracking/listeners/beneficiary-events.listener.spec.ts';
let s=fs.readFileSync(p,'utf8');
function rep(a,b){ if(!s.includes(a)) throw new Error('missing: '+a.slice(0,60)); s=s.replace(a,()=>b); }
rep("expect(createForPromotion).toHaveBeenCalledTimes(2);","// The second event finds the sheet and creates nothing.\n    expect(createForPromotion).toHaveBeenCalledTimes(1);");
s=s.replace(/    const withoutModel = setup\(\);[\s\S]*?expect\(noModelDao\)\.toBeDefined\(\);\n/,
`    const withoutModel = setup();
    withoutModel.createForPromotion.mockResolvedValueOnce(null);
    await withoutModel.bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    expect(await withoutModel.sheet()).toBeNull();
`);
s=s.replace(/  it\('ignores an unknown beneficiary and survives a failing write'[\s\S]*$/,
`  it('ignores an unknown beneficiary', async () => {
    const { bus, audit } = setup();

    await expect(
      bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, {
        ...changed,
        beneficiaryId: 'ghost',
      }),
    ).resolves.toBeUndefined();

    expect(audit.entries).toHaveLength(0);
  });

  it('keeps the sheet as it was when the transaction fails', async () => {
    const { bus, sheet, setStatus, transactions } = setup();
    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    setStatus(BeneficiaryStatus.WITHDRAWN);
    transactions.failWith = new Error('database down');

    await expect(
      bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed),
    ).resolves.toBeUndefined();

    expect((await sheet())?.record.status).toBe(TrackingRecordStatus.OPEN);
  });
});
`);
rep("      audit,\n      canWriteGrades,","      audit,\n      transactions,\n      canWriteGrades,");
fs.writeFileSync(p,s);
