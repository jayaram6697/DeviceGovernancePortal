using System.Threading.Channels;
using Microsoft.Extensions.DependencyInjection;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class RemoteCommandQueue(
    IServiceScopeFactory scopeFactory,
    ILogger<RemoteCommandQueue> logger) : BackgroundService, IRemoteCommandQueue
{
    private readonly Channel<Guid> _commands = Channel.CreateUnbounded<Guid>();

    public void Enqueue(Guid commandId)
    {
        if (!_commands.Writer.TryWrite(commandId))
        {
            throw new InvalidOperationException("The command could not be added to the processing queue.");
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var commandId in _commands.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var service = scope.ServiceProvider.GetRequiredService<IRemoteCommandService>();
                await service.ProcessAsync(commandId, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Remote command {CommandId} could not be processed.", commandId);
                await using var scope = scopeFactory.CreateAsyncScope();
                var service = scope.ServiceProvider.GetRequiredService<IRemoteCommandService>();
                await service.FailAsync(commandId, "The provider could not complete this command. Try again.", stoppingToken);
            }
        }
    }
}
