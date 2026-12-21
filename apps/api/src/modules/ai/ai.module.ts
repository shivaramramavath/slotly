import { Global, Module, type DynamicModule } from '@nestjs/common';
import { AppConfigService } from '../../config/config.service.js';
import { BlueprintModule } from '../blueprint/blueprint.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { AiAgentService } from './application/ai-agent.service.js';
import { AI_TOKENS, type ILlmProvider } from './domain/llm-provider.port.js';
import { AiBudgetAndThreadStore } from './infrastructure/ai-mongo.repository.js';
import { DisabledLlmAdapter } from './infrastructure/disabled-llm.adapter.js';
import { GroqLlmProvider } from './infrastructure/groq-llm.adapter.js';
import { LangGraphBlueprintPlanner } from './infrastructure/langgraph-planner.adapter.js';
import { AiController } from './presentation/ai.controller.js';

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
