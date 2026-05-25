trigger OpportunityTrigger on Opportunity (before insert, before update) {
    // Automatically evaluate record sizing metrics based on the transactional amount
    for (Opportunity opp : Trigger.new) {
        if (opp.Amount == null) {
            opp.Size__c = ''; 
        } else if (opp.Amount < 1000) { // 11. Custom threshold lower bound
            opp.Size__c = 'Small';
        } else if (opp.Amount > 100000) { // 11. Custom threshold upper bound
            opp.Size__c = 'Large';
        } else {
            opp.Size__c = 'Middle';
        }
    }
}