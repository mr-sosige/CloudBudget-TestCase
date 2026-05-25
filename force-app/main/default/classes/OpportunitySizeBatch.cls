public class OpportunitySizeBatch implements Database.Batchable<sObject> {

    // Collect all historical data rows to process
    public Database.QueryLocator start(Database.BatchableContext bc) {
        return Database.getQueryLocator('SELECT Id, Amount, Size__c FROM Opportunity');
    }

    // Process records in small batches to preserve system execution limits
    public void execute(Database.BatchableContext bc, List<Opportunity> scope) {
        for (Opportunity opp : scope) {
            if (opp.Amount == null) {
                opp.Size__c = '';
            } else if (opp.Amount < 1000) {
                opp.Size__c = 'Small';
            } else if (opp.Amount > 100000) {
                opp.Size__c = 'Large';
            } else {
                opp.Size__c = 'Middle';
            }
        }
        update scope;
    }

    public void finish(Database.BatchableContext bc) {
        // Post-execution operations can be put here if necessary
    }
}