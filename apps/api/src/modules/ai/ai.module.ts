import { Global, Module, type DynamicModule } from '@nestjs/common';
import { AppConfigService } from '../../config/config.service.js';
import { BlueprintModule } from '../blueprint/index.js';
import { ProjectsModule } from '../projects/index.js';
import { AiAgentService } from './application/services/ai-agent.service.js';
import { type ILlmProvider } from './application/interfaces/llm-provider.port.js';
import { AI_TOKENS } from './ai.tokens.js';
import { AiBudgetAndThreadStore } from './infrastructure/persistence/repositories/ai-mongo.repository.js';
import { DisabledLlmAdapter } from './infrastructure/external/disabled-llm.adapter.js';
import { GroqLlmProvider } from './infrastructure/external/groq-llm.adapter.js';
import { LangGraphBlueprintPlanner } from './infrastructure/external/langgraph-planner.adapter.js';
import { AiController } from './presentation/http/controllers/ai.controller.js';

@Global()
@Module({})
export class AiModule {
  static forRoot(llmOverride?: ILlmProvider): DynamicModule {
    return {
      module: AiModule,
      imports: [ProjectsModule, BlueprintModule],
      controllers: [AiController],
      providers: [
        llmOverride
          ? { provide: AI_TOKENS.LLM_PROVIDER, useValue: llmOverride }
          : {
              provide: AI_TOKENS.LLM_PROVIDER,
              useFactory: (config: AppConfigService): ILlmProvider => {
                if (config.ai.enabled && config.ai.provider === 'groq' && config.ai.groqApiKey) {
                  return new GroqLlmProvider({
                    apiKey: config.ai.groqApiKey,
                    fastModelName: config.ai.fastModel,
                    planModelName: config.ai.planModel,
                  });
                }
                return new DisabledLlmAdapter();
              },
              inject: [AppConfigService],
            },
        { provide: AI_TOKENS.THREAD_STORE, useClass: AiBudgetAndThreadStore },
        { provide: AI_TOKENS.PLANNER_GRAPH, useClass: LangGraphBlueprintPlanner },
        AiAgentService,
      ],
      exports: [AI_TOKENS.LLM_PROVIDER, AiAgentService],
    };
  }
}
